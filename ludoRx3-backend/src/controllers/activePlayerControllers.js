import db from "../config/db.js";
import { calculateIsCurrentlyActive, formatISTDateTimeForSQL } from "../utils/istDateTime.js";

/**
 * Check if a player can play on a board
 * Returns the active player info if someone is currently playing
 */
export const checkActivePlayer = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { boardId, playerId, flmId } = req.body;

    if (!boardId) {
      return res.status(400).json({
        success: false,
        message: "boardId is required",
      });
    }

    // Get the FLM ID to check (either directly provided or look up from player)
    let targetFlmId = flmId;

    if (!targetFlmId && playerId) {
      // Check if playerId is an FLM
      const [flmCheck] = await connection.execute(
        `SELECT flmId FROM flms WHERE flmId = ? LIMIT 1`,
        [playerId]
      );

      if (flmCheck.length > 0) {
        targetFlmId = playerId;
      } else {
        // Check if playerId is an MR and get their FLM
        const [mrCheck] = await connection.execute(
          `SELECT flmId FROM mrs WHERE mrId = ? LIMIT 1`,
          [playerId]
        );

        if (mrCheck.length > 0) {
          targetFlmId = mrCheck[0].flmId;
        }
      }
    }

    if (!targetFlmId) {
      return res.status(400).json({
        success: false,
        message: "Could not determine team (flmId)",
      });
    }

    // Check for currently active player for this team on this board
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
      LEFT JOIN flms f ON ap.playerId = f.flmId AND ap.playerRole = 'FLM'
      LEFT JOIN mrs m ON ap.playerId = m.mrId AND ap.playerRole = 'MR'
      WHERE ap.boardId = ? 
        AND ap.flmId = ?
        AND (ap.endTime IS NULL OR ap.endTime > NOW())
      ORDER BY ap.startTime DESC
      LIMIT 1`,
      [boardId, targetFlmId]
    );

    const isActive = activeRows.length > 0;
    const activePlayer = isActive ? activeRows[0] : null;

    // Check if the requesting player is the active player
    const isRequestingPlayerActive = isActive && activePlayer.playerId === playerId;

    // Determine if board should be view-only for this player
    const isViewOnly = isActive && !isRequestingPlayerActive;

    return res.status(200).json({
      success: true,
      data: {
        hasActivePlayer: isActive,
        activePlayer: activePlayer,
        isViewOnly: isViewOnly,
        canPlay: !isActive || isRequestingPlayerActive,
        message: isViewOnly
          ? `${activePlayer.playerName || activePlayer.playerId} is currently playing for this team`
          : isActive
          ? "You are the active player"
          : "No active player - anyone from the team can play",
      },
    });
  } catch (error) {
    console.error("Error checking active player:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

/**
 * Set a player as active for a board
 * Only one player per team can be active at a time
 */
export const setActivePlayer = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { boardId, playerId, playerRole, teamName, endTime } = req.body;

    if (!boardId || !playerId) {
      return res.status(400).json({
        success: false,
        message: "boardId and playerId are required",
      });
    }

    // Determine player role and FLM ID
    let role = playerRole;
    let flmId = null;

    // Check if player is FLM
    const [flmCheck] = await connection.execute(
      `SELECT flmId, flmName, teamName FROM flms WHERE flmId = ? LIMIT 1`,
      [playerId]
    );

    if (flmCheck.length > 0) {
      role = role || "FLM";
      flmId = playerId;
    } else {
      // Check if player is MR
      const [mrCheck] = await connection.execute(
        `SELECT mrId, mrName, flmId FROM mrs WHERE mrId = ? LIMIT 1`,
        [playerId]
      );

      if (mrCheck.length > 0) {
        role = role || "MR";
        flmId = mrCheck[0].flmId;
      }
    }

    if (!flmId) {
      return res.status(404).json({
        success: false,
        message: "Player not found",
      });
    }

    // Verify the board exists and the FLM is a player on it
    const [boardCheck] = await connection.execute(
      `SELECT id FROM boards 
       WHERE id = ? 
         AND (player1 = ? OR player2 = ? OR player3 = ? OR player4 = ?)`,
      [boardId, flmId, flmId, flmId, flmId]
    );

    if (boardCheck.length === 0) {
      return res.status(403).json({
        success: false,
        message: "This team is not a player on this board",
      });
    }

    await connection.beginTransaction();

    // End any existing active sessions for this team on this board
    await connection.execute(
      `UPDATE activePlayers 
       SET endTime = NOW(), updatedAt = NOW(), isCurrentlyActive = NULL
       WHERE boardId = ? 
         AND flmId = ?
         AND (endTime IS NULL OR endTime > NOW())`,
      [boardId, flmId]
    );

    // Get team name from FLM if not provided
    let actualTeamName = teamName;
    if (!actualTeamName) {
      const [flmData] = await connection.execute(
        `SELECT teamName FROM flms WHERE flmId = ? LIMIT 1`,
        [flmId]
      );
      actualTeamName = flmData[0]?.teamName || null;
    }

    // Calculate isCurrentlyActive
    const currentTime = formatISTDateTimeForSQL();
    const isCurrentlyActive = calculateIsCurrentlyActive(currentTime, endTime || null);

    // Insert new active player record (id is auto-generated UUID)
    await connection.execute(
      `INSERT INTO activePlayers (playerId, playerRole, boardId, teamName, flmId, startTime, endTime, isCurrentlyActive)
       VALUES (?, ?, ?, ?, ?, NOW(), ?, ?)`,
      [playerId, role, boardId, actualTeamName, flmId, endTime || null, isCurrentlyActive]
    );

    await connection.commit();

    // Fetch the created record (by unique active criteria since UUID doesn't return insertId)
    const [newRecord] = await connection.execute(
      `SELECT * FROM activePlayers 
       WHERE playerId = ? AND boardId = ? AND flmId = ? AND (endTime IS NULL OR endTime > NOW())
       ORDER BY startTime DESC LIMIT 1`,
      [playerId, boardId, flmId]
    );

    return res.status(201).json({
      success: true,
      message: "Active player set successfully",
      data: newRecord[0],
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error setting active player:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

/**
 * End active player session
 * Allows other team members to play
 */
export const endActivePlayer = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { boardId, playerId, flmId } = req.body;

    if (!boardId) {
      return res.status(400).json({
        success: false,
        message: "boardId is required",
      });
    }

    if (!playerId && !flmId) {
      return res.status(400).json({
        success: false,
        message: "Either playerId or flmId is required",
      });
    }

    let targetFlmId = flmId;

    // If flmId not provided, determine it from playerId
    if (!targetFlmId && playerId) {
      const [flmCheck] = await connection.execute(
        `SELECT flmId FROM flms WHERE flmId = ? LIMIT 1`,
        [playerId]
      );

      if (flmCheck.length > 0) {
        targetFlmId = playerId;
      } else {
        const [mrCheck] = await connection.execute(
          `SELECT flmId FROM mrs WHERE mrId = ? LIMIT 1`,
          [playerId]
        );

        if (mrCheck.length > 0) {
          targetFlmId = mrCheck[0].flmId;
        }
      }
    }

    if (!targetFlmId) {
      return res.status(400).json({
        success: false,
        message: "Could not determine team",
      });
    }

    // Build the update query
    let updateQuery = `
      UPDATE activePlayers 
      SET endTime = NOW(), updatedAt = NOW(), isCurrentlyActive = NULL
      WHERE boardId = ? 
        AND flmId = ?
        AND (endTime IS NULL OR endTime > NOW())
    `;
    let params = [boardId, targetFlmId];

    // If specific player provided, only end their session
    if (playerId) {
      updateQuery = `
        UPDATE activePlayers 
        SET endTime = NOW(), updatedAt = NOW(), isCurrentlyActive = NULL
        WHERE boardId = ? 
          AND playerId = ?
          AND (endTime IS NULL OR endTime > NOW())
      `;
      params = [boardId, playerId];
    }

    const [result] = await connection.execute(updateQuery, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "No active session found to end",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Active player session ended successfully",
      data: {
        affectedRows: result.affectedRows,
      },
    });
  } catch (error) {
    console.error("Error ending active player:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

/**
 * Get all active players for a board
 */
export const getActivePlayers = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { boardId } = req.params;

    if (!boardId) {
      return res.status(400).json({
        success: false,
        message: "boardId is required",
      });
    }

    const [rows] = await connection.execute(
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
      LEFT JOIN flms f ON ap.playerId = f.flmId AND ap.playerRole = 'FLM'
      LEFT JOIN mrs m ON ap.playerId = m.mrId AND ap.playerRole = 'MR'
      WHERE ap.boardId = ?
        AND (ap.endTime IS NULL OR ap.endTime > NOW())
      ORDER BY ap.flmId, ap.startTime DESC`,
      [boardId]
    );

    return res.status(200).json({
      success: true,
      data: rows,
      total: rows.length,
    });
  } catch (error) {
    console.error("Error getting active players:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

/**
 * Get active player history for a board/player
 */
export const getActivePlayerHistory = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { boardId, playerId, flmId } = req.query;

    let query = `
      SELECT 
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
      LEFT JOIN flms f ON ap.playerId = f.flmId AND ap.playerRole = 'FLM'
      LEFT JOIN mrs m ON ap.playerId = m.mrId AND ap.playerRole = 'MR'
      WHERE 1=1
    `;
    const params = [];

    if (boardId) {
      query += ` AND ap.boardId = ?`;
      params.push(boardId);
    }

    if (playerId) {
      query += ` AND ap.playerId = ?`;
      params.push(playerId);
    }

    if (flmId) {
      query += ` AND ap.flmId = ?`;
      params.push(flmId);
    }

    query += ` ORDER BY ap.startTime DESC LIMIT 100`;

    const [rows] = await connection.execute(query, params);

    return res.status(200).json({
      success: true,
      data: rows,
      total: rows.length,
    });
  } catch (error) {
    console.error("Error getting active player history:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

/**
 * Helper function to check if a player can act (used by sockets)
 * Returns { canPlay: boolean, isViewOnly: boolean, activePlayer: object|null, message: string }
 */
export const canPlayerPlayOnBoard = async (boardId, playerId) => {
  const connection = await db.getConnection();

  try {
    if (!boardId || !playerId) {
      return {
        canPlay: false,
        isViewOnly: true,
        activePlayer: null,
        message: "Missing boardId or playerId",
      };
    }

    // Determine player's FLM ID
    let flmId = null;

    const [flmCheck] = await connection.execute(
      `SELECT flmId FROM flms WHERE flmId = ? LIMIT 1`,
      [playerId]
    );

    if (flmCheck.length > 0) {
      flmId = playerId;
    } else {
      const [mrCheck] = await connection.execute(
        `SELECT flmId FROM mrs WHERE mrId = ? LIMIT 1`,
        [playerId]
      );

      if (mrCheck.length > 0) {
        flmId = mrCheck[0].flmId;
      }
    }

    if (!flmId) {
      return {
        canPlay: false,
        isViewOnly: true,
        activePlayer: null,
        message: "Player not found",
      };
    }

    // Check for currently active player for this team on this board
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
      LEFT JOIN flms f ON ap.playerId = f.flmId AND ap.playerRole = 'FLM'
      LEFT JOIN mrs m ON ap.playerId = m.mrId AND ap.playerRole = 'MR'
      WHERE ap.boardId = ? 
        AND ap.flmId = ?
        AND (ap.endTime IS NULL OR ap.endTime > NOW())
      ORDER BY ap.startTime DESC
      LIMIT 1`,
      [boardId, flmId]
    );

    const hasActivePlayer = activeRows.length > 0;
    const activePlayer = hasActivePlayer ? activeRows[0] : null;
    const isRequestingPlayerActive = hasActivePlayer && activePlayer.playerId === playerId;

    return {
      canPlay: !hasActivePlayer || isRequestingPlayerActive,
      isViewOnly: hasActivePlayer && !isRequestingPlayerActive,
      activePlayer: activePlayer,
      flmId: flmId,
      message: hasActivePlayer && !isRequestingPlayerActive
        ? `${activePlayer.playerName || activePlayer.playerId} is currently playing for this team`
        : hasActivePlayer
        ? "You are the active player"
        : "No active player restriction",
    };
  } catch (error) {
    console.error("Error in canPlayerPlayOnBoard:", error);
    return {
      canPlay: false,
      isViewOnly: true,
      activePlayer: null,
      message: "Error checking active player status",
    };
  } finally {
    if (connection) connection.release();
  }
};

