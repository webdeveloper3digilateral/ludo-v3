import db from "../config/db.js";
import { formatISTDateTimeForSQL, calculateIsCurrentlyActive } from "../utils/istDateTime.js";
import { checkActivePlayerForSocket } from "../utils/checkActivePlayer.js";
import { recomputeTurnStateForBoard } from "./turnState.js";
import webpush from 'web-push';
import { subscriptions } from '../../index.js'; // ✅ Import subscriptions from index.js
 
/**
 * Handle when a player clicks "Join" button to become active
 * Creates a new activePlayers record with startTime = NOW() and endTime = NULL
 */
export const joinGameAsActive = async (io, socket, payload, ack) => {
  const safeAck = (x) => {
    try {
      ack?.(x);
    } catch {}
  };
 
  let connection = null;
 
  try {
    const { boardId, playerId, userId } = payload ?? {};
 
    if (!boardId || !playerId) {
      return safeAck({
        ok: false,
        msg: "Missing required fields: boardId or playerId",
      });
    }
 
    // userId is the actual logged-in user's id (used for active player checking)
    // playerId is the board player id (FLM id for MRs, used for game logic)
    const actualUserId = userId || playerId;
 
    connection = await db.getConnection();
 
    // Determine player's FLM ID (team identifier)
    let flmId = null;
    let playerRole = null;
    let teamName = null;
    let playerName = null;
 
    const [flmCheck] = await connection.execute(
      `SELECT flmId, flmName, teamName FROM flms WHERE flmId = ? LIMIT 1`,
      [actualUserId]
    );
 
    if (flmCheck.length > 0) {
      flmId = actualUserId;
      playerRole = "FLM";
      teamName = flmCheck[0].teamName;
      playerName = flmCheck[0].flmName;
    } else {
      const [mrCheck] = await connection.execute(
        `SELECT mrId, mrName, flmId FROM mrs WHERE mrId = ? LIMIT 1`,
        [actualUserId]
      );
 
      if (mrCheck.length > 0) {
        flmId = mrCheck[0].flmId;
        playerRole = "MR";
        playerName = mrCheck[0].mrName;
       
        // Get team name from FLM
        const [flmData] = await connection.execute(
          `SELECT teamName FROM flms WHERE flmId = ? LIMIT 1`,
          [flmId]
        );
        teamName = flmData[0]?.teamName || null;
      }
    }
 
    if (!flmId) {
      return safeAck({
        ok: false,
        msg: "Player not found in system",
      });
    }
 
    // 🔒 BALANCE CHECK - Only allow MRs with dice rolls > 0 to join
    if (playerRole === "MR") {
      // const [mrBalance] = await connection.execute(
      //   `SELECT COALESCE(currentDiceRollBalance, 0) AS balance FROM mrs WHERE mrId = ? LIMIT 1`,
      //   [actualUserId]
      // );
     
      // if (!mrBalance.length || Number(mrBalance[0].balance) <= 0) {
      //   return safeAck({
      //     ok: false,
      //     msg: "You have insufficient dice rolls to play. Please upload to earn more dice rolls.",
      //   });
      // }
 
      // 🔒 UNUSED DICE VALUES CHECK - Check if MR has any unused dice values (approved uploads with isUsed=0)
      const [unusedDiceValues] = await connection.execute(
        `SELECT COUNT(*) AS count
         FROM uploads
         WHERE mrId = ?
           AND status = 'approved'
           AND isUsed = 0`,
        [actualUserId]
      );
     
      if (!unusedDiceValues.length || Number(unusedDiceValues[0].count) <= 0) {
        return safeAck({
          ok: false,
          msg: "You have no unused dice values. Please upload and get approvals to earn dice values before joining.",
        });
      }
    }
 
    // Validate board exists and FLM is a player on it
    const [boardCheck] = await connection.execute(
      `SELECT id, winner1, winner2, winner3, loser FROM boards
       WHERE id = ?
       AND (player1 = ? OR player2 = ? OR player3 = ? OR player4 = ?)`,
      [boardId, flmId, flmId, flmId, flmId]
    );
 
    if (boardCheck.length === 0) {
      return safeAck({
        ok: false,
        msg: "Board not found or FLM is not a player on this board",
      });
    }
 
    // Check if player is a winner or loser - prevent them from joining as active
    const board = boardCheck[0];
    const isWinner = board.winner1 === flmId ||
                    board.winner2 === flmId ||
                    board.winner3 === flmId ||
                    board.loser === flmId;
 
    if (isWinner) {
      return safeAck({
        ok: false,
        msg: "You have already finished this game and cannot join as active player",
      });
    }
 
    // Ensure socket.userId is set (should already be set from joinGame, but set it here for safety)
    if (socket.userId !== actualUserId) {
      socket.userId = actualUserId;
    }
 
    // Check if there's already an active player for this team
    const activeCheck = await checkActivePlayerForSocket(boardId, actualUserId);
    if (activeCheck.canPlay && activeCheck.requestingPlayerRecord?.isCurrentlyActive === 1) {
      return safeAck({
        ok: false,
        msg: "You are already the active player",
      });
    }
 
    // Check if another team member is currently active
    if (activeCheck.activePlayer && activeCheck.activePlayer.playerId !== actualUserId) {
      return safeAck({
        ok: false,
        msg: `${activeCheck.activePlayer.playerName || activeCheck.activePlayer.playerId} is currently playing for this team`,
      });
    }
 
    await connection.beginTransaction();
 
    // End any existing active sessions for this team on this board
    await connection.execute(
      `UPDATE activePlayers
       SET endTime = NOW(), updatedAt = NOW(), isCurrentlyActive = NULL
       WHERE boardId = ?
         AND flmId = ?
         AND isCurrentlyActive = 1`,
      [boardId, flmId]
    );
 
    // Create new active player record with startTime = NOW() and endTime = NULL
    const startTime = formatISTDateTimeForSQL();
    const isCurrentlyActive = calculateIsCurrentlyActive(startTime, null); // Should be 1
 
    await connection.execute(
      `INSERT INTO activePlayers (playerId, playerRole, boardId, teamName, flmId, startTime, endTime, isCurrentlyActive)
       VALUES (?, ?, ?, ?, ?, NOW(), NULL, ?)`,
      [actualUserId, playerRole, boardId, teamName, flmId, isCurrentlyActive]
    );
 
    await connection.commit();
 
    // Fetch logged-in MR's stats for bottom card display
    let loggedInMrStats = null;
    if (playerRole === "MR") {
      const [mrStats] = await connection.execute(
        `SELECT
          COALESCE(m.currentDiceRollBalance, 0) AS currentDiceRollBalance,
          COALESCE(m.currentHeartBalance, m.hearts, 0) AS currentHeartBalance,
          COALESCE((SELECT COALESCE(SUM(actualMoves), 0) FROM moveLogs WHERE playerId = ? AND boardId = ? AND role = 'MR'), 0) AS mrBoardMoves,
          dr.diceValue AS unplayedDiceValue,
          dr.rolledAt AS unplayedDiceRolledAt
        FROM mrs m
        LEFT JOIN diceRolls dr
          ON dr.playerId = m.mrId
          AND dr.role = 'MR'
          AND dr.currentBoardId = ?
          AND dr.diceValue IS NOT NULL
        WHERE m.mrId = ?`,
        [actualUserId, boardId, boardId, actualUserId]
      );
 
      // Fetch dice values from uploads table (same query as getDiceValuesByMrId)
      const [diceValues] = await connection.execute(
        `SELECT
          id,
          diceValue,
          dateOfUpload,
          timeOfUpload,
          type,
          points,
          diceRollBalance
        FROM uploads
        WHERE mrId = ?
          AND status = 'approved'
          AND isUsed = 0
        ORDER BY dateOfUpload ASC, timeOfUpload ASC`,
        [actualUserId]
      );
     
      if (mrStats.length > 0) {
        loggedInMrStats = {
          mrId: actualUserId,
          flmId: flmId,
          currentDiceRollBalance: mrStats[0].currentDiceRollBalance,
          currentHeartBalance: mrStats[0].currentHeartBalance,
          mrBoardMoves: mrStats[0].mrBoardMoves,
          unplayedDiceValue: mrStats[0].unplayedDiceValue || null,
          unplayedDiceRolledAt: mrStats[0].unplayedDiceRolledAt || null,
          diceValues: diceValues || []
        };
        console.log('[joinGameAsActive] Logged-in MR stats:', loggedInMrStats);
      }
    }
 
    // Recompute turn state to check if we now have 2+ active players (should start timer)
    const turnState = await recomputeTurnStateForBoard(io, boardId);
 
    // ✅ BROADCAST: Notify all players (including sender) that this player joined as active
    io.to(boardId).emit("activePlayerJoined", {
      boardId,
      playerId: actualUserId,
      playerName,
      playerRole,
      flmId,
      turnState,
      loggedInMrStats,
      message: `${playerName || actualUserId} joined as active player`,
    });
 
    // ✅ Broadcast playerJoined event for sound trigger
    io.to(boardId).emit("playerJoined", {
      success: true,
      boardId,
      playerId: actualUserId,
      playerName,
      playerRole,
      teamName,
      flmId,
      socketId: socket.id,
      joinedAt: new Date().toISOString(),
      message: `${playerName || actualUserId} joined the game`,
      timestamp: Date.now()
    });
 
    console.log(`📤 [joinGameAsActive] Broadcasted playerJoined sound event to room ${boardId} for ${playerName}`);
 
    // ✅ NEW: Send push notifications to all subscribed users
    console.log('🔍 [Push] Checking subscriptions for board:', boardId);
    console.log('   - subscriptions Map exists?', !!subscriptions);
    console.log('   - subscriptions Map has boardId?', subscriptions?.has(boardId));
    console.log('   - All boards in Map:', subscriptions ? Array.from(subscriptions.keys()) : 'undefined');
 
    const boardSubscriptions = subscriptions?.get(boardId) || [];
    console.log(`📱 [Push] Found ${boardSubscriptions.length} subscribers for board ${boardId}`);
 
    if (boardSubscriptions.length === 0) {
      console.log('⚠️ [Push] No subscriptions found! Cannot send push notifications.');
    } else {
      for (const sub of boardSubscriptions) {
        console.log('📤 [Push] Attempting to send to socket:', sub.socketId);
       
        const pushPayload = JSON.stringify({
          title: 'Player Joined! 🎲',
          body: `${playerName} joined the game`,
          url: `/board/${boardId}`,
          timestamp: Date.now()
        });
       
        try {
          await webpush.sendNotification(sub.subscription, pushPayload);
          console.log('✅ [Push] Sent successfully to socket:', sub.socketId);
        } catch (err) {
          console.error('❌ [Push] Failed for socket:', sub.socketId);
          console.error('   Error:', err.message);
          console.error('   Status:', err.statusCode);
         
          // Remove invalid subscription
          if (err.statusCode === 410 || err.statusCode === 404) {
            const index = boardSubscriptions.indexOf(sub);
            if (index > -1) {
              boardSubscriptions.splice(index, 1);
              console.log('🗑️ [Push] Removed invalid subscription');
            }
          }
        }
      }
    }
 
    return safeAck({
      ok: true,
      msg: "Successfully joined as active player",
      data: {
        playerId: actualUserId,
        playerName,
        playerRole,
        flmId,
        turnState,
        loggedInMrStats,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error in joinGameAsActive:", error);
    return safeAck({
      ok: false, 
      msg: "Failed to join as active player",
      error: error.message,
    });
  } finally {
    if (connection) {
      try {
        connection.release();
      } catch (e) {
        console.error("Error releasing connection:", e);
      }
    }
  }
};
 
 
 