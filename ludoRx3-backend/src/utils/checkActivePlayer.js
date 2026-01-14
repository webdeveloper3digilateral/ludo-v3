import db from "../config/db.js";
import { calculateIsCurrentlyActive, formatISTDateTimeForSQL } from "../utils/istDateTime.js";

/**
 * Check if a player is the active player for their team on a board
 * Used by socket handlers to enforce view-only mode
 * 
 * @param {string} boardId - The board ID
 * @param {string} playerId - The player ID (can be FLM or MR)
 * @returns {Promise<{canPlay: boolean, isViewOnly: boolean, activePlayer: object|null, message: string}>}
 */
export const checkActivePlayerForSocket = async (boardId, playerId) => {
  let connection = null;
  
  try {
    if (!boardId || !playerId) {
      return {
        canPlay: false,
        isViewOnly: true,
        activePlayer: null,
        message: "Missing boardId or playerId",
      };
    }

    connection = await db.getConnection();

    // Clean up expired active players for this board before checking (defensive approach)
    // This ensures we're always working with current data
    const currentTimeIST = formatISTDateTimeForSQL();
    await connection.execute(
      `UPDATE activePlayers 
       SET isCurrentlyActive = NULL, updatedAt = NOW()
       WHERE boardId = ?
         AND isCurrentlyActive = 1
         AND endTime IS NOT NULL
         AND endTime <= ?`,
      [boardId, currentTimeIST]
    );

    // Determine player's FLM ID (team identifier)
    let flmId = null;
    let playerRole = null;

    const [flmCheck] = await connection.execute(
      `SELECT flmId FROM flms WHERE flmId = ? LIMIT 1`,
      [playerId]
    );

    if (flmCheck.length > 0) {
      flmId = playerId;
      playerRole = "FLM";
    } else {
      const [mrCheck] = await connection.execute(
        `SELECT flmId FROM mrs WHERE mrId = ? LIMIT 1`,
        [playerId]
      );

      if (mrCheck.length > 0) {
        flmId = mrCheck[0].flmId;
        playerRole = "MR";
      }
    }

    if (!flmId) {
      return {
        canPlay: false,
        isViewOnly: true,
        activePlayer: null,
        playerRole: null,
        flmId: null,
        message: "Player not found in system",
      };
    }

    // Check for currently active player for this team on this board
    // Using CONVERT to handle charset mismatch between activePlayers (utf8mb4) and flms/mrs (utf8mb3)
    // Only check for records where isCurrentlyActive = 1 (set by application code)
    const [activeRows] = await connection.execute(
      `SELECT 
        ap.id,
        ap.playerId,
        ap.playerRole,
        ap.boardId,
        ap.teamName,
        ap.flmId,
        ap.startTime,
        ap.endTime,
        CASE 
          WHEN ap.playerRole = 'FLM' THEN f.flmName
          WHEN ap.playerRole = 'MR' THEN m.mrName
          ELSE NULL
        END as playerName
      FROM activePlayers ap
      LEFT JOIN flms f ON CONVERT(ap.playerId USING utf8mb3) = f.flmId AND ap.playerRole = 'FLM'
      LEFT JOIN mrs m ON CONVERT(ap.playerId USING utf8mb3) = m.mrId AND ap.playerRole = 'MR'
      WHERE ap.boardId = ? 
        AND CONVERT(ap.flmId USING utf8mb3) = ?
        AND ap.isCurrentlyActive = 1
        AND (ap.endTime IS NULL OR ap.endTime > NOW())
      ORDER BY ap.startTime DESC
      LIMIT 1`,
      [boardId, flmId]
    );

    const hasActivePlayer = activeRows.length > 0;
    const activePlayer = hasActivePlayer ? activeRows[0] : null;
    
    // Check if requesting player has their own active record (endTime NULL or future)
    // Only check for records where isCurrentlyActive = 1 (set by application code)
    const [requestingPlayerActive] = await connection.execute(
      `SELECT 
        ap.id,
        ap.playerId,
        ap.playerRole,
        ap.boardId,
        ap.teamName,
        ap.flmId,
        ap.startTime,
        ap.endTime,
        CASE 
          WHEN ap.playerRole = 'FLM' THEN f.flmName
          WHEN ap.playerRole = 'MR' THEN m.mrName
          ELSE NULL
        END as playerName
      FROM activePlayers ap
      LEFT JOIN flms f ON CONVERT(ap.playerId USING utf8mb3) = f.flmId AND ap.playerRole = 'FLM'
      LEFT JOIN mrs m ON CONVERT(ap.playerId USING utf8mb3) = m.mrId AND ap.playerRole = 'MR'
      WHERE ap.boardId = ? 
        AND CONVERT(ap.playerId USING utf8mb3) = ?
        AND ap.isCurrentlyActive = 1
        AND (ap.endTime IS NULL OR ap.endTime > NOW())
      ORDER BY ap.startTime DESC
      LIMIT 1`,
      [boardId, playerId]
    );

    const hasRequestingPlayerRecord = requestingPlayerActive.length > 0;
    const requestingPlayerRecord = hasRequestingPlayerRecord ? requestingPlayerActive[0] : null;

    // Strict rules:
    // 1. Player MUST have their own activePlayers record with endTime NULL or future to play
    // 2. If another player from same team is active (endTime NULL), this player cannot play (even if they have a record)
    // 3. If no record exists for requesting player → view-only
    // 4. If requesting player's record has endTime in past → view-only
    
    // Check if requesting player's record is valid (endTime NULL or future)
    const requestingPlayerRecordValid = hasRequestingPlayerRecord && 
      (requestingPlayerRecord.endTime === null || 
       (requestingPlayerRecord.endTime && new Date(requestingPlayerRecord.endTime) > new Date()));
    
    // Check if another team member is currently active (endTime NULL)
    const anotherTeamMemberActive = hasActivePlayer && 
      activePlayer.playerId !== playerId && 
      activePlayer.endTime === null;
    
    // Can play only if:
    // - Requesting player has valid active record
    // - AND no other team member is active
    const canPlay = requestingPlayerRecordValid && !anotherTeamMemberActive;
    const isViewOnly = !canPlay;

    return {
      canPlay: canPlay,
      isViewOnly: isViewOnly,
      activePlayer: hasActivePlayer ? activePlayer : null,
      requestingPlayerRecord: requestingPlayerRecord,
      playerRole: playerRole,
      flmId: flmId,
      message: !hasRequestingPlayerRecord
        ? "No active session found for you on this board."
        : anotherTeamMemberActive
        ? `${activePlayer.playerName || activePlayer.playerId} is currently playing for this team`
        : !requestingPlayerRecordValid
        ? "Your session has ended or is not active"
        : canPlay
        ? "You are the active player"
        : "Cannot play at this time",
    };
  } catch (error) {
    console.error("Error in checkActivePlayerForSocket:", error);
    // On error, allow play to prevent blocking legitimate users
    return {
      canPlay: true,
      isViewOnly: false,
      activePlayer: null,
      message: "Error checking active player status - allowing play",
    };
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

/**
 * Auto-set a player as active when they start playing
 * Called when a player successfully rolls dice or moves a pawn
 * 
 * @param {string} boardId - The board ID
 * @param {string} playerId - The player ID
 * @param {string} playerRole - 'FLM' or 'MR'
 * @param {string} flmId - The FLM ID (team identifier)
 */
export const autoSetActivePlayer = async (boardId, playerId, playerRole, flmId) => {
  let connection = null;
  
  try {
    if (!boardId || !playerId || !flmId) {
      return { success: false, message: "Missing required parameters" };
    }

    connection = await db.getConnection();

    // Check if player is a winner or loser on this board - prevent them from joining as active
    const [boardCheck] = await connection.execute(
      `SELECT winner1, winner2, winner3, loser 
       FROM boards 
       WHERE id = ?`,
      [boardId]
    );

    if (boardCheck.length > 0) {
      const board = boardCheck[0];
      const isWinner = board.winner1 === flmId || 
                      board.winner2 === flmId || 
                      board.winner3 === flmId || 
                      board.loser === flmId;

      if (isWinner) {
        return { 
          success: false, 
          message: "You have already finished this game and cannot join as active player" 
        };
      }
    }

    // Check if there's already an active player for this team
    const [existingActive] = await connection.execute(
      `SELECT id, playerId FROM activePlayers 
       WHERE boardId = ? AND flmId = ? 
       AND (endTime IS NULL OR endTime > NOW())
       LIMIT 1`,
      [boardId, flmId]
    );

    // If this player is already active, no need to do anything
    if (existingActive.length > 0 && existingActive[0].playerId === playerId) {
      return { success: true, message: "Player already active" };
    }

    // If someone else is active, don't auto-set (they should be blocked elsewhere)
    if (existingActive.length > 0) {
      return { 
        success: false, 
        message: "Another player is already active for this team",
        activePlayerId: existingActive[0].playerId 
      };
    }

    // Get team name
    const [flmData] = await connection.execute(
      `SELECT teamName FROM flms WHERE flmId = ? LIMIT 1`,
      [flmId]
    );
    const teamName = flmData[0]?.teamName || null;

    // Calculate isCurrentlyActive (startTime is NOW(), endTime is NULL, so it's active)
    const currentTime = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const isCurrentlyActive = calculateIsCurrentlyActive(currentTime, null);

    // Insert new active player record
    await connection.execute(
      `INSERT INTO activePlayers (playerId, playerRole, boardId, teamName, flmId, startTime, endTime, isCurrentlyActive)
       VALUES (?, ?, ?, ?, ?, NOW(), NULL, ?)`,
      [playerId, playerRole || 'FLM', boardId, teamName, flmId, isCurrentlyActive]
    );

    return { success: true, message: "Player set as active" };
  } catch (error) {
    console.error("Error in autoSetActivePlayer:", error);
    return { success: false, message: error.message };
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



