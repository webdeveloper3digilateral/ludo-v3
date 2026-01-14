import db from "../config/db.js";
import { canPlayerAct, recomputeTurnStateForBoard, advanceTurnAfterMove } from "./turnState.js";
import { checkActivePlayerForSocket, autoSetActivePlayer } from "../utils/checkActivePlayer.js";
import { createNotification } from "../utils/createNotification.js";

export const rollDice = async (io, socket, payload, ack) => {
  const safeAck = (x) => { try { ack?.(x); } catch {} };
  // console.log("rolldicePayload", payload);

  let conn = null;
  try {
    const { boardId, playerId, userId, diceValue, validMoves } = payload ?? {};

    // Basic validation
    if (!boardId || !playerId || diceValue === undefined || diceValue === null) {
      return safeAck({ ok: false, msg: "Missing required fields: boardId, playerId, or diceValue" });
    }

    if (socket.boardId !== boardId || socket.playerId !== playerId) {
      return safeAck({ ok: false, msg: "Invalid player or board" });
    }

    // userId is the actual logged-in user's id (MR or FLM)
    // playerId is the board slot id (FLM)
    // For MRs, actualUserId must be the MR ID, not the FLM ID
    const actualUserId = userId || playerId;

    // 🔒 ACTIVE PLAYER CHECK - Only one player per team can play at a time
    const activeCheck = await checkActivePlayerForSocket(boardId, actualUserId);
    if (!activeCheck.canPlay) {
      return safeAck({ 
        ok: false, 
        msg: activeCheck.message,
        isViewOnly: true,
        activePlayer: activeCheck.activePlayer
      });
    }

    // Determine actor role - check from database (not randomly assigned)
    // activeCheck.playerRole is determined by checking flms/mrs tables in checkActivePlayerForSocket
    if (!activeCheck.playerRole) {
      return safeAck({ ok: false, msg: "Player role could not be determined" });
    }
    const actorRole = activeCheck.playerRole;
    if (actorRole !== "MR") {
      return safeAck({ ok: false, msg: "Only MR can play; FLM is view-only" });
    }

    // For MRs, ensure we use the MR ID (not FLM ID) for balance checking
    // If the requesting player is the active player and is an MR, use their MR ID
    const mrIdForBalance = (actorRole === "MR" && activeCheck.requestingPlayerRecord?.playerRole === "MR")
      ? activeCheck.requestingPlayerRecord.playerId
      : (actorRole === "MR" ? actualUserId : playerId);

    // 🔒 TURN & BALANCE CHECK (pass mrIdForBalance for MR balance checking)
    const can = await canPlayerAct(io, boardId, playerId, mrIdForBalance, actorRole);
    if (!can.ok) {
      if (can.reason === "NO_BALANCE") {
        return safeAck({ ok: false, msg: "Insufficient dice rolls. Please upload to earn more." });
      }
      if (can.reason === "NOT_YOUR_TURN") {
        return safeAck({ ok: false, msg: "Not your turn" });
      }
      return safeAck({ ok: false, msg: "Cannot roll dice" });
    }

    // 🔒 Auto-set this player as active for their team (if not already)
    await autoSetActivePlayer(boardId, actualUserId, actorRole, activeCheck.flmId);

    // Use the MR ID for the actor (from requestingPlayerRecord if available, otherwise actualUserId)
    const actorId = (actorRole === "MR" && activeCheck.requestingPlayerRecord?.playerRole === "MR")
      ? activeCheck.requestingPlayerRecord.playerId
      : (actorRole === "MR" ? actualUserId : playerId);
    const teamFlmId = activeCheck.flmId || playerId;

    // 🔒 WINNER CHECK - Prevent winners/losers from rolling dice
    const [boardWinnerCheck] = await db.execute(
      `SELECT winner1, winner2, winner3, loser 
       FROM boards 
       WHERE id = ?`,
      [boardId]
    );

    if (boardWinnerCheck.length > 0) {
      const board = boardWinnerCheck[0];
      const isWinner = board.winner1 === teamFlmId || 
                      board.winner2 === teamFlmId || 
                      board.winner3 === teamFlmId || 
                      board.loser === teamFlmId;

      if (isWinner) {
        return safeAck({ 
          ok: false, 
          msg: "You have already finished this game and cannot roll dice" 
        });
      }
    }

    // 🔒 Check if player has an unplayed dice roll - must make move first
    const [existingDice] = await db.execute(
      `SELECT diceValue, currentBoardId, rolledAt FROM diceRolls 
       WHERE playerId = ? AND role = ? AND diceValue IS NOT NULL`,
      [actorId, actorRole]
    );
    
    // Debug log to help diagnose false positives
    if (existingDice.length > 0) {
      console.log(`[rollDice] Existing dice check for ${actorId}: found diceValue=${existingDice[0].diceValue}, boardId=${existingDice[0].currentBoardId}, requested boardId=${boardId}, rolledAt=${existingDice[0].rolledAt}`);
    }
    
    // Only block if the unplayed dice is for THIS board
    if (existingDice.length > 0 && existingDice[0].diceValue != null && existingDice[0].currentBoardId == boardId) {
      return safeAck({ 
        ok: false, 
        msg: `You have an unplayed dice roll (${existingDice[0].diceValue}). Please make your move before rolling again.` 
      });
    }
    
    // If there's a stale dice record from another board, clear it
    if (existingDice.length > 0 && existingDice[0].diceValue != null && existingDice[0].currentBoardId != boardId) {
      console.log(`[rollDice] Clearing stale dice for ${actorId} from board ${existingDice[0].currentBoardId}`);
      await db.execute(
        `UPDATE diceRolls SET diceValue = NULL, currentBoardId = ? WHERE playerId = ? AND role = ?`,
        [boardId, actorId, actorRole]
      );
    }

    // Notify clients that player started rolling
    io.to(boardId).emit("playerStartedRolling", {
      boardId,
      playerId,
      timestamp: new Date().toISOString()
    });

    // get a transaction connection
    conn = await db.getConnection();
    await conn.beginTransaction();

    // If dice is not 6, decrement the actor's balance and mirror to team FLM
    if (diceValue !== 6) {
      if (actorRole === "MR") {
        // Update MR's balance
        await conn.execute(
          `UPDATE mrs 
           SET currentDiceRollBalance = GREATEST(COALESCE(currentDiceRollBalance,0) - 1, 0),
               diceRolled = COALESCE(diceRolled,0) + 1
           WHERE mrId = ?`,
          [actorId]
        );
        // Also mirror to FLM's balance to keep team stats in sync
        await conn.execute(
          `UPDATE flms 
           SET currentDiceRollBalance = GREATEST(COALESCE(currentDiceRollBalance,0) - 1, 0),
               diceRolled = COALESCE(diceRolled,0) + 1
           WHERE flmId = ?`,
          [teamFlmId]
        );
      } else {
        // FLM is rolling, only update FLM
        await conn.execute(
          `UPDATE flms 
           SET currentDiceRollBalance = GREATEST(COALESCE(currentDiceRollBalance,0) - 1, 0),
               diceRolled = COALESCE(diceRolled,0) + 1
           WHERE flmId = ?`,
          [teamFlmId]
        );
      }
    }

    // Fetch board status and team name for diceRolls record
    const [boardRows] = await conn.execute(
      `SELECT status FROM boards WHERE id = ?`,
      [boardId]
    );
    const boardStatus = boardRows[0]?.status || 'active';
    
    // Fetch team name from FLMs table (for MRs, use their flmId; for FLMs, use their own id)
    let teamName = null;
    if (actorRole === "MR") {
      const [mrRows] = await conn.execute(
        `SELECT flmId FROM mrs WHERE mrId = ?`,
        [actorId]
      );
      if (mrRows.length > 0 && mrRows[0].flmId) {
        const [flmRows] = await conn.execute(
          `SELECT teamName FROM flms WHERE flmId = ?`,
          [mrRows[0].flmId]
        );
        teamName = flmRows[0]?.teamName || null;
      }
    } else if (actorRole === "FLM") {
      const [flmRows] = await conn.execute(
        `SELECT teamName FROM flms WHERE flmId = ?`,
        [actorId]
      );
      teamName = flmRows[0]?.teamName || null;
    }

    // Store the roll in diceRolls and diceRollLogs (per-actor, role-aware)
    // Include boardStatus, currentBoardId, and teamName similar to FLM records
    // Use CURRENT_TIMESTAMP(3) for millisecond precision (same as moveLogs table)
    await conn.execute(
      `INSERT INTO diceRolls (playerId, role, diceValue, rolledAt, currentBoardId, boardStatus, teamName, activePlayerId)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP(3), ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE 
         diceValue = VALUES(diceValue), 
         rolledAt = CURRENT_TIMESTAMP(3), 
         currentBoardId = VALUES(currentBoardId), 
         boardStatus = VALUES(boardStatus),
         teamName = VALUES(teamName),
         activePlayerId = VALUES(activePlayerId), 
         role = VALUES(role)`,
      [actorId, actorRole, diceValue, boardId, boardStatus, teamName, actorId]
    );
    
    await conn.execute(
      `INSERT INTO diceRollLogs (boardId, playerId, role, diceValue, validMoves, rolledAt)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP(3))`,
      [boardId, actorId, actorRole, diceValue, validMoves]
    );

    // Retrieve all dice rolls for this board (per-actor, role-aware, include teamId)
    const [allPlayers] = await conn.execute(
      `SELECT 
         dr.playerId,
         dr.role,
         dr.diceValue,
         dr.rolledAt,
         COALESCE(m.mrName, f.flmName) AS playerName,
         COALESCE(m.flmId, f.flmId) AS teamId
       FROM diceRolls dr
       LEFT JOIN mrs m ON dr.role = 'MR' AND dr.playerId = m.mrId
       LEFT JOIN flms f ON dr.role = 'FLM' AND dr.playerId = f.flmId
       WHERE dr.currentBoardId = ?
       ORDER BY dr.rolledAt DESC`,
      [boardId]
    );

    // Fetch updated player stats immediately after roll (to show updated diceRolled count)
    const [updatedPlayerStats] = await conn.execute(
      `SELECT
        f.flmId AS playerId,
        f.flmName AS playerName,
        -- Always show team-level stats for top cards (team balance, not individual MR balance)
        f.currentDiceRollBalance AS currentDiceRollBalance,
        -- MR diceRolled for display (immediately updated after roll)
        CASE 
          WHEN ap.playerRole = 'MR' AND ap.playerId IS NOT NULL THEN COALESCE(m.diceRolled, 0)
          ELSE NULL
        END AS diceRolled,
        -- MR's moves on THIS board (count from moveLogs)
        CASE 
          WHEN ap.playerRole = 'MR' AND ap.playerId IS NOT NULL THEN COALESCE(mrBoardMoves.moveCount, 0)
          ELSE NULL
        END AS mrBoardMoves,
        ap.playerId AS activePlayerId,
        COALESCE(ap.playerRole, NULL) AS activePlayerRole
      FROM boards b
      LEFT JOIN flms f ON f.flmId IN (b.player1, b.player2, b.player3, b.player4)
      LEFT JOIN activePlayers ap
        ON ap.boardId = b.id
       AND ap.flmId = f.flmId
       AND ap.isCurrentlyActive = 1
      LEFT JOIN mrs m
        ON m.mrId = ap.playerId
       AND ap.playerRole = 'MR'
       AND ap.isCurrentlyActive = 1
      LEFT JOIN (
        SELECT playerId, boardId, COUNT(*) AS moveCount
        FROM moveLogs
        WHERE role = 'MR'
        GROUP BY playerId, boardId
      ) mrBoardMoves 
        ON mrBoardMoves.playerId = ap.playerId
       AND mrBoardMoves.boardId = b.id
       AND ap.playerRole = 'MR'
      WHERE b.id = ?`,
      [boardId]
    );

    // 🔍 DEBUG: Log updated player stats after dice roll
    console.log('[rollDice] Updated player stats after roll:', JSON.stringify(updatedPlayerStats, null, 2));

    // Fetch logged-in MR's updated stats (for bottom card display)
    let loggedInMrStats = null;
    if (actorRole === "MR" && actorId) {
      const [mrStats] = await conn.execute(
        `SELECT 
          COALESCE(m.currentDiceRollBalance, 0) AS currentDiceRollBalance,
          COALESCE(m.currentHeartBalance, m.hearts, 0) AS currentHeartBalance,
          COALESCE((SELECT COALESCE(SUM(actualMoves), 0) FROM moveLogs WHERE playerId = ? AND boardId = ? AND role = 'MR'), 0) AS mrBoardMoves,
          m.flmId
        FROM mrs m
        WHERE m.mrId = ?`,
        [actorId, boardId, actorId]
      );
      
      if (mrStats.length > 0) {
        loggedInMrStats = {
          mrId: actorId,
          flmId: mrStats[0].flmId,
          currentDiceRollBalance: mrStats[0].currentDiceRollBalance,
          currentHeartBalance: mrStats[0].currentHeartBalance,
          mrBoardMoves: mrStats[0].mrBoardMoves
        };
        console.log('[rollDice] Logged-in MR stats after roll:', loggedInMrStats);
      }
    }

    // Commit the transaction
    await conn.commit();

    // Build base roll result
    const rollResult = {
      boardId,
      playerId: actorId, // actor who rolled
      actorRole,
      teamId: teamFlmId,
      diceValue,
      isAllPawnsLocked: validMoves === false, // for client animation timing
      allPlayersDice: allPlayers.map(p => ({
        playerId: p.playerId,
        role: p.role,
        teamId: p.teamId,
        playerName: p.playerName,
        diceValue: p.diceValue,
        rolledAt: p.rolledAt,
        isDiceRolling: p.playerId === actorId
      })),
      updatedPlayers: updatedPlayerStats, // Include updated player stats with diceRolled count
      loggedInMrStats // Include logged-in MR's updated stats
    };

    // Ack the roller immediately
    safeAck({
      ok: true,
      msg: validMoves ? "Dice rolled successfully" : "No valid moves available",
      ...rollResult
    });

    // Broadcast dice roll to ALL players
    io.to(boardId).emit("diceRolled", rollResult);

    const [[playerData]] = await db.execute(
  `SELECT flmName, teamName FROM flms WHERE flmId = ?`,
  [playerId]
);
 
    // 🔔 Notification for dice roll
    await createNotification(
      boardId,
      actorId, // ✅ Use actorId (MR or FLM who rolled)
      actorRole, // ✅ Pass role
      "dice_roll",
      `{actorName} rolled a ${diceValue}`, // ✅ Use placeholder
      {
        playerId: actorId,
        diceValue,
        validMoves,
      }
    );
 

    await recomputeTurnStateForBoard(io, boardId);

    // 🔥 AUTO-CLEAR DICE if no valid moves (merged diceClear logic)
    if (validMoves === false) {
      console.log(`Auto-clearing dice for ${playerId} (no valid moves)`);
      
      // Fetch board status and team name for diceRolls record update
      const [boardRows] = await db.execute(
        `SELECT status FROM boards WHERE id = ?`,
        [boardId]
      );
      const boardStatus = boardRows[0]?.status || 'active';
      
      // Fetch team name from FLMs table (for MRs, use their flmId; for FLMs, use their own id)
      let teamName = null;
      if (actorRole === "MR") {
        const [mrRows] = await db.execute(
          `SELECT flmId FROM mrs WHERE mrId = ?`,
          [actorId]
        );
        if (mrRows.length > 0 && mrRows[0].flmId) {
          const [flmRows] = await db.execute(
            `SELECT teamName FROM flms WHERE flmId = ?`,
            [mrRows[0].flmId]
          );
          teamName = flmRows[0]?.teamName || null;
        }
      } else if (actorRole === "FLM") {
        const [flmRows] = await db.execute(
          `SELECT teamName FROM flms WHERE flmId = ?`,
          [actorId]
        );
        teamName = flmRows[0]?.teamName || null;
      }
      
      // Clear the roller's diceValue in DB (same as old diceClear, but role-aware)
      // Also update boardStatus, currentBoardId, and teamName
      // Use CURRENT_TIMESTAMP(3) for millisecond precision (same as moveLogs table)
      await db.execute(
        `INSERT INTO diceRolls (playerId, role, diceValue, rolledAt, currentBoardId, boardStatus, teamName)
         VALUES (?, ?, NULL, CURRENT_TIMESTAMP(3), ?, ?, ?)
         ON DUPLICATE KEY UPDATE 
           diceValue = NULL, 
           rolledAt = CURRENT_TIMESTAMP(3),
           currentBoardId = VALUES(currentBoardId),
           boardStatus = VALUES(boardStatus),
           teamName = VALUES(teamName)`,
        [actorId, actorRole, boardId, boardStatus, teamName]
      );

      // Get updated dice state after clearing (role-aware)
      const [updatedPlayers] = await conn.execute(
        `SELECT 
           dr.playerId,
           dr.role,
           dr.diceValue,
           dr.rolledAt,
           COALESCE(m.mrName, f.flmName) AS playerName,
           COALESCE(m.flmId, f.flmId) AS teamId
         FROM diceRolls dr
         LEFT JOIN mrs m ON dr.role = 'MR' AND dr.playerId = m.mrId
         LEFT JOIN flms f ON dr.role = 'FLM' AND dr.playerId = f.flmId
         WHERE dr.currentBoardId = ?
         ORDER BY dr.rolledAt DESC`,
        [boardId]
      );

      const clearResult = {
        boardId,
        playerId: actorId,
        actorRole,
        teamId: teamFlmId,
        diceValue: null,
        allPlayersDice: updatedPlayers.map(p => ({
          playerId: p.playerId,
          role: p.role,
          teamId: p.teamId,
          playerName: p.playerName,
          diceValue: p.diceValue,
          rolledAt: p.rolledAt
        }))
      };

      // Broadcast diceCleared to ALL players (including roller)
      io.to(boardId).emit("diceCleared", clearResult);
      
      // 🔥 ADVANCE TURN if no valid moves - player cannot act, so turn should pass
      // This prevents players from rolling repeatedly when they need a specific dice value
      await advanceTurnAfterMove(io, boardId, playerId, diceValue);
    }

    return;

  } catch (err) {
    // Rollback transaction
    try {
      if (conn) await conn.rollback();
    } catch (rbErr) {
      console.error("Rollback failed:", rbErr);
    }

    console.error("Error in rollDice:", err);
    
    // Provide user-friendly error messages for common issues
    let userMessage = "Failed to roll dice";
    if (err.code === 'ER_LOCK_WAIT_TIMEOUT') {
      userMessage = "Server is busy. Please try again.";
    } else if (err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT') {
      userMessage = "Connection issue. Please try again.";
    }
    
    return safeAck({
      ok: false,
      msg: userMessage,
      error: err.message
    });
  } finally {
    if (conn) {
      try {
        conn.release();
      } catch (releaseErr) {
        console.error("Error releasing DB connection:", releaseErr);
      }
    }
  }
};