import db from "../config/db.js";
import { checkActivePlayerForSocket } from "../utils/checkActivePlayer.js";

export const givePawnHeart = async (io, socket, payload, ack) => {
  const safeAck = (x) => { try { ack?.(x); } catch {} };
  let conn = null;

  try {
    const { boardId, pawnId, playerId } = payload ?? {};

    // 1) Validation
    if (!boardId || !pawnId || !playerId) {
      console.error("Missing required fields", { boardId, pawnId, playerId });
      return safeAck({
        ok: false,
        msg: "Missing required fields: boardId, pawnId, or playerId",
      });
    }

    const actualUserId = socket?.userId || playerId;

    // Only MR can play; enforce active player
    const activeCheck = await checkActivePlayerForSocket(boardId, actualUserId);
    if (!activeCheck.canPlay || (activeCheck.playerRole && activeCheck.playerRole !== "MR")) {
      return safeAck({ ok: false, msg: activeCheck.message || "Only MR can play; FLM is view-only", isViewOnly: true });
    }

    const actorId = actualUserId;
    const teamFlmId = activeCheck.flmId || playerId;

    try {
      conn = await db.getConnection();
    } catch (connErr) {
      console.error("DB connection error:", connErr);
      return safeAck({
        ok: false,
        msg: "Failed to establish database connection",
        error: connErr.message,
      });
    }

    try {
      await conn.beginTransaction();

      // 2) Check if actor (MR) has hearts balance
      const [[mrRow]] = await conn.execute(
        `SELECT hearts, currentHeartBalance FROM mrs WHERE mrId = ?`,
        [actorId]
      );

      if (!mrRow) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "Player not found" });
      }

      const availableHearts = Number(mrRow.currentHeartBalance ?? mrRow.hearts ?? 0);
      if (availableHearts < 1) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "No hearts available" });
      }

      // 3) Check pawn ownership and current heart status
      const [[pawnRow]] = await conn.execute(
        `SELECT id, playerId, hasHeart, color, type, currentPosition 
         FROM pawns 
         WHERE id = ? AND boardId = ?`,
        [pawnId, boardId]
      );

      if (!pawnRow) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "Pawn not found for this board" });
      }

      if (pawnRow.playerId !== playerId) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "You cannot give heart to this pawn" });
      }

      if (pawnRow.hasHeart === 1) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "Pawn already has a heart" });
      }

      // Only allow giving hearts to pawns on main board (not base or center)
      if (pawnRow.type !== 'main') {
        await conn.rollback();
        return safeAck({ 
          ok: false, 
          msg: "Can only give hearts to pawns on the main board" 
        });
      }

      // 4) Deduct heart from MR and mirror to FLM
      const [mrUpdateResult] = await conn.execute(
        `UPDATE mrs 
         SET hearts = GREATEST(hearts - 1, 0),
             currentHeartBalance = GREATEST(COALESCE(currentHeartBalance,0) - 1, 0)
         WHERE mrId = ? AND COALESCE(currentHeartBalance, hearts, 0) >= 1`,
        [actorId]
      );

      if (mrUpdateResult.affectedRows === 0) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "Failed to deduct heart from MR balance" });
      }

      const [flmUpdateResult] = await conn.execute(
        `UPDATE flms 
         SET currentHeartBalance = GREATEST(COALESCE(currentHeartBalance, hearts, 0) - 1, 0)
         WHERE flmId = ? AND COALESCE(currentHeartBalance, hearts, 0) >= 1`,
        [teamFlmId]
      );

      // 5) Give heart to pawn
      const [pawnUpdateResult] = await conn.execute(
        `UPDATE pawns 
         SET hasHeart = 1 
         WHERE id = ?`,
        [pawnId]
      );

      if (pawnUpdateResult.affectedRows === 0) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "Failed to give heart to pawn" });
      }

      // 6) Optional: Log the heart transaction (role-aware)
      await conn.execute(
        `INSERT INTO heartLogs 
         (boardId, playerId, role, pawnId, action, timestamp) 
         VALUES (?, ?, 'MR', ?, 'GIVE_HEART', NOW())`,
        [boardId, actorId, pawnId]
      );

      await conn.commit();
      console.log(`Heart given to pawn ${pawnId} by player ${playerId}`);

    } catch (txErr) {
      console.error("Transaction error:", txErr);
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error("Rollback failed:", rbErr);
      }
      return safeAck({
        ok: false,
        msg: "Transaction failed",
        error: txErr.message,
      });
    } finally {
      if (conn) {
        try {
          conn.release();
        } catch {}
      }
    }

    // -------- Build delta snapshot --------
    try {
      // Fetch logged-in MR's updated stats (for bottom card display)
      let loggedInMrStats = null;
      if (actorId) {
        const [mrStats] = await db.execute(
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
          console.log('[givePawnHeart] Logged-in MR stats after heart deduction:', loggedInMrStats);
        }
      }

      // Fetch updated pawn
      const [[updatedPawn]] = await db.execute(
        `SELECT id, boardId, playerId, type, color, moves, movesLost, 
                prevPosition, currentPosition, isSafe, kills, hasHeart
         FROM pawns
         WHERE id = ?`,
        [pawnId]
      );

      // Fetch updated player data
      const [playerRows] = await db.execute(
        `
        SELECT
          f.flmId AS playerId,
          f.flmName AS playerName,
          COALESCE(pn.kills, 0) AS kills,
          f.currentDiceRollBalance,
          f.currentMoveBalance,
          
          f.teamName,
          COALESCE(f.currentHeartBalance, 0) AS hearts,
          
          COALESCE(pn.moves, 0) AS moves,
          COALESCE(pn.movesLost, 0) AS movesLost,
          COALESCE(pn.color, '') AS color,
          COALESCE(pn.home, 0) AS home,
          pn.lastMovedAt AS lastMovedAt,
          dr.activePlayerId AS activePlayerId,
          m.mrName AS activePlayerName,
          m.role AS activePlayerRole
        FROM boards b
        INNER JOIN flms f
          ON f.flmId IN (b.player1, b.player2, b.player3, b.player4)
        LEFT JOIN (
          SELECT 
            playerId, 
            boardId,
            SUM(CASE WHEN type = 'center' THEN 1 ELSE 0 END) AS home,
            SUM(kills) AS kills,
            SUM(moves) AS moves,
            MIN(color) AS color,
            SUM(movesLost) AS movesLost,
            MAX(lastMovedAt) AS lastMovedAt
          FROM pawns
          WHERE boardId = ?
          GROUP BY playerId, boardId
        ) pn 
          ON pn.playerId = f.flmId 
          AND pn.boardId = b.id
        LEFT JOIN diceRolls dr
          ON dr.currentBoardId = b.id
          AND dr.playerId = f.flmId
        LEFT JOIN mrs m
          ON m.mrId = dr.activePlayerId
        WHERE b.id = ? AND f.flmId = ?
        ORDER BY pn.color;
        `,
        [boardId, boardId, playerId]
      );

      // Get board winners for win position
      const [boardRows] = await db.execute(
        `SELECT winner1, winner2, winner3, loser FROM boards WHERE id = ?`,
        [boardId]
      );
      const board = boardRows[0] ?? {};

      const getWinPosition = (pid) => {
        if (board.winner1 === pid) return 1;
        if (board.winner2 === pid) return 2;
        if (board.winner3 === pid) return 3;
        if (board.loser === pid) return 4;
        return null;
      };

      // Get all players for ranking
      const [allPlayersRows] = await db.execute(
        `
        SELECT f.flmId AS playerId, COALESCE(SUM(p.moves), 0) AS moves
        FROM boards b
        INNER JOIN flms f ON f.flmId IN (b.player1, b.player2, b.player3, b.player4)
        LEFT JOIN pawns p ON p.playerId = f.flmId AND p.boardId = b.id
        WHERE b.id = ?
        GROUP BY f.flmId
        `,
        [boardId]
      );

      const getRank = (playerId, players) => {
        const sorted = [...players].sort((a, b) => b.moves - a.moves);
        const index = sorted.findIndex(p => p.playerId === playerId);
        return index === -1 ? null : index + 1;
      };

      const updatedPlayer = playerRows[0] ? {
        playerId: playerRows[0].playerId,
        activePlayer: playerRows[0].activePlayerId ? {
          id: playerRows[0].activePlayerId, 
          name: playerRows[0].activePlayerName, 
          role: playerRows[0].activePlayerRole
        } : null,
        playerName: playerRows[0].playerName,
        kills: Number(playerRows[0].kills ?? 0),
        currentDiceRollBalance: Number(playerRows[0].currentDiceRollBalance ?? 0),
        currentMoveBalance: Number(playerRows[0].currentMoveBalance ?? 0),
        moves: Number(playerRows[0].moves ?? 0),
        movesLost: Number(playerRows[0].movesLost ?? 0),
        color: playerRows[0].color,
        hearts: Number(playerRows[0].hearts ?? 0),
        spades: Number(playerRows[0].spades ?? 0),
        home: Number(playerRows[0].home ?? 0),
        teamName: playerRows[0].teamName,
        diamonds: Number(playerRows[0].diamonds ?? 0),
        winPosition: getWinPosition(playerRows[0].playerId),
        rank: getRank(playerRows[0].playerId, allPlayersRows),
        lastMovedAt: playerRows[0].lastMovedAt
      } : null;

      const delta = {
        success: true,
        data: {
          boardId,
          updatedPawns: updatedPawn ? [{
            id: updatedPawn.id,
            boardId: updatedPawn.boardId,
            playerId: updatedPawn.playerId,
            type: updatedPawn.type,
            color: updatedPawn.color,
            prevPosition: String(updatedPawn.prevPosition ?? ""),
            currentPosition: String(updatedPawn.currentPosition ?? ""),
            isSafe: Number(updatedPawn.isSafe ?? 0),
            hasHeart: Number(updatedPawn.hasHeart ?? 0),
            moves: Number(updatedPawn.moves ?? 0),
            movesLost: Number(updatedPawn.movesLost ?? 0),
            kills: Number(updatedPawn.kills ?? 0),
          }] : [],
          updatedPlayers: updatedPlayer ? [updatedPlayer] : [],
          loggedInMrStats, // Include logged-in MR's updated stats for bottom card
        },
      };

      // Broadcast to room
      io.to(boardId).emit("pawnMoved", delta);
      return safeAck({ ok: true, msg: "Heart given successfully", ...delta });

    } catch (snapshotErr) {
      console.error("Error building delta snapshot:", snapshotErr);
      return safeAck({
        ok: false,
        msg: "Heart was given but failed to build response",
        error: snapshotErr.message,
      });
    }

  } catch (err) {
    console.error("Fatal error in givePawnHeart:", err);
    return safeAck({
      ok: false,
      msg: "Unexpected server error",
      error: err.message,
    });
  }
};