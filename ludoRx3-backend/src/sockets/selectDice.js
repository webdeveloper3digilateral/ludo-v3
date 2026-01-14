import db from "../config/db.js";
import { checkActivePlayerForSocket, autoSetActivePlayer } from "../utils/checkActivePlayer.js";

export const selectDice = async (io, socket, payload, ack) => {
  const safeAck = (x) => { try { ack?.(x); } catch {} };

  try {
    const { boardId, playerId, userId, selectedValue, uploadId } = payload ?? {};

    // Basic validation
    if (!boardId || !playerId || selectedValue === undefined || !uploadId) {
      return safeAck({ ok: false, msg: "Missing required fields" });
    }

    if (socket.boardId !== boardId || socket.playerId !== playerId) {
      return safeAck({ ok: false, msg: "Invalid player or board" });
    }

    const actualUserId = userId || playerId;

    // 🔒 ACTIVE PLAYER CHECK
    const activeCheck = await checkActivePlayerForSocket(boardId, actualUserId);
    if (!activeCheck.canPlay) {
      return safeAck({ 
        ok: false, 
        msg: activeCheck.message,
        isViewOnly: true,
        activePlayer: activeCheck.activePlayer
      });
    }

    const actorRole = activeCheck.playerRole;
    if (actorRole !== "MR") {
      return safeAck({ ok: false, msg: "Only MR can play" });
    }

    // 🔒 Auto-set this player as active
    await autoSetActivePlayer(boardId, actualUserId, actorRole, activeCheck.flmId);

    const actorId = actualUserId;
    const teamFlmId = activeCheck.flmId || playerId;

    // 🔒 WINNER CHECK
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
          msg: "You have already finished this game" 
        });
      }
    }

    // ✅ Verify the upload belongs to this MR and is unused
    const [uploadCheck] = await db.execute(
      `SELECT id, diceValue, isUsed, mrId 
       FROM uploads 
       WHERE id = ? AND mrId = ? AND status = 'approved' AND isUsed = 0`,
      [uploadId, actorId]
    );

    if (uploadCheck.length === 0) {
      return safeAck({ 
        ok: false, 
        msg: "Invalid dice selection - already used or not found" 
      });
    }

    if (uploadCheck[0].diceValue !== selectedValue) {
      return safeAck({ 
        ok: false, 
        msg: "Dice value mismatch" 
      });
    }

    console.log(`✅ [selectDice] Valid selection: ${selectedValue} for ${actorId}`);

    // Store the selected dice (don't mark as used yet - wait for move)
    const conn = await db.getConnection();
    await conn.beginTransaction();

    try {
      // Store in diceRolls (same as before, but we're "selecting" not "rolling")
      const [boardRows] = await conn.execute(
        `SELECT status FROM boards WHERE id = ?`,
        [boardId]
      );
      const boardStatus = boardRows[0]?.status || 'active';
      
      let teamName = null;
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
        [actorId, actorRole, selectedValue, boardId, boardStatus, teamName, actorId]
      );

      await conn.commit();

      // Return success
      safeAck({
        ok: true,
        msg: "Dice selected successfully",
        diceValue: selectedValue
      });

      console.log(`✅ [selectDice] Dice ${selectedValue} selected by ${actorId}`);

    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

  } catch (err) {
    console.error("❌ [selectDice] Error:", err);
    return safeAck({
      ok: false,
      msg: "Failed to select dice",
      error: err.message
    });
  }
};
