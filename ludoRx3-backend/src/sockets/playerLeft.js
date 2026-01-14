import db from "../config/db.js";
import { formatISTDateTimeForSQL } from "../utils/istDateTime.js";

/**
 * Handle when a player leaves the board or switches tabs
 * Only updates endTime if it's NULL (no expiration set)
 * If endTime is already set (future date), don't update it
 */
export const playerLeft = async (io, socket, payload, ack) => {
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

    const [flmCheck] = await connection.execute(
      `SELECT flmId FROM flms WHERE flmId = ? LIMIT 1`,
      [actualUserId]
    );

    if (flmCheck.length > 0) {
      flmId = actualUserId;
      playerRole = "FLM";
    } else {
      const [mrCheck] = await connection.execute(
        `SELECT flmId FROM mrs WHERE mrId = ? LIMIT 1`,
        [actualUserId]
      );

      if (mrCheck.length > 0) {
        flmId = mrCheck[0].flmId;
        playerRole = "MR";
      }
    }

    if (!flmId) {
      return safeAck({
        ok: false,
        msg: "Player not found in system",
      });
    }

    // Check if this player has an active record with endTime = NULL
    // Only update if endTime IS NULL (no expiration set)
    console.log(`[playerLeft] Checking for active record: boardId=${boardId}, playerId=${actualUserId}, flmId=${flmId}`);
    
    const [activeRecord] = await connection.execute(
      `SELECT id, endTime, isCurrentlyActive 
       FROM activePlayers 
       WHERE boardId = ? 
         AND playerId = ?
         AND flmId = ?
         AND endTime IS NULL
         AND isCurrentlyActive = 1
       LIMIT 1`,
      [boardId, actualUserId, flmId]
    );

    console.log(`[playerLeft] Found ${activeRecord.length} active record(s) with endTime = NULL`);

    if (activeRecord.length > 0) {
      // Update endTime to NOW() and set isCurrentlyActive to 0
      const currentTime = formatISTDateTimeForSQL();
      console.log(`[playerLeft] Updating endTime to ${currentTime} for record ${activeRecord[0].id}`);
      
      await connection.execute(
        `UPDATE activePlayers 
         SET endTime = ?, updatedAt = ?, isCurrentlyActive = NULL
         WHERE id = ?`,
        [currentTime, currentTime, activeRecord[0].id]
      );
      
      console.log(`[playerLeft] Successfully updated endTime for player ${actualUserId}`);

      // // 🔧 Clear any unplayed dice rolls for this player on this board
      // // This prevents them from being stuck with "unplayed dice" when they rejoin
      // const [clearedDice] = await connection.execute(
      //   `UPDATE diceRolls 
      //    SET diceValue = NULL, rolledAt = CURRENT_TIMESTAMP(3)
      //    WHERE playerId = ? AND currentBoardId = ? AND diceValue IS NOT NULL`,
      //   [actualUserId, boardId]
      // );
      // if (clearedDice.affectedRows > 0) {
      //   console.log(`[playerLeft] Cleared unplayed dice for player ${actualUserId} on board ${boardId}`);
      // }
      // Keep unplayed dice stored; player must use it when they rejoin.

      // Recompute turn state to check if we now have < 2 active players (should stop timer)
      const { recomputeTurnStateForBoard } = await import("./turnState.js");
      const turnState = await recomputeTurnStateForBoard(io, boardId);

      // Notify all players in the board that this player left
      io.to(boardId).emit("activePlayerLeft", {
        boardId,
        playerId: actualUserId,
        flmId,
        turnState, // Include turn state so frontend knows if timer stopped
        message: "Player left the game",
      });

      return safeAck({
        ok: true,
        msg: "Player session ended",
      });
    }

    // // No active record with endTime = NULL found, but still clear any stale dice
    // // and recompute turn state because the leaving player might be the last online person from their team
    // const [clearedDice] = await connection.execute(
    //   `UPDATE diceRolls 
    //    SET diceValue = NULL, rolledAt = CURRENT_TIMESTAMP(3)
    //    WHERE playerId = ? AND currentBoardId = ? AND diceValue IS NOT NULL`,
    //   [actualUserId, boardId]
    // );
    // if (clearedDice.affectedRows > 0) {
    //   console.log(`[playerLeft] Cleared stale dice for player ${actualUserId} on board ${boardId}`);
    // }
    
    // No active record with endTime = NULL found, but still recompute turn state
    // because the leaving player might be the last online person from their team
    // Keep unplayed dice stored; player must use it when they rejoin.

    const { recomputeTurnStateForBoard } = await import("./turnState.js");
    await recomputeTurnStateForBoard(io, boardId);

    return safeAck({
      ok: true,
      msg: "No active session to end",
    });
  } catch (error) {
    console.error("Error in playerLeft:", error);
    return safeAck({
      ok: false,
      msg: "Failed to handle player leave",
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

