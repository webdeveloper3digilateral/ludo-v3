import db from "../config/db.js";
import { formatISTDateTimeForSQL, getISTDateTime } from "./istDateTime.js";
import { recomputeTurnStateForBoard } from "../sockets/turnState.js";
import cron from "node-cron";

// Inactivity timeout in minutes - players who haven't rolled dice in this time will be marked inactive
const INACTIVITY_TIMEOUT_MINUTES = 2;

// Store Socket.IO instance for cron job
let ioInstance = null;

/**
 * Check for inactive players who haven't rolled dice in the last 10 minutes
 * Marks them as inactive and emits events to notify clients
 * 
 * @param {Server} io - Socket.IO server instance
 * @returns {Promise<{success: boolean, inactivePlayers: Array, error?: string}>}
 */
export const checkInactivePlayers = async (io) => {
  const connection = await db.getConnection();
  
  try {
    const currentTimeIST = formatISTDateTimeForSQL();
    
    // Calculate time X minutes ago in IST (where X = INACTIVITY_TIMEOUT_MINUTES)
    // Use getISTDateTime() to get current IST time, then subtract the timeout
    const istNow = getISTDateTime();
    const inactivityThresholdTime = new Date(istNow.getTime() - (INACTIVITY_TIMEOUT_MINUTES * 60 * 1000)); // Subtract timeout in milliseconds
    const inactivityThresholdIST = formatISTDateTimeForSQL(inactivityThresholdTime);
    
    console.log(`[Inactivity Check] Checking for inactive players at ${currentTimeIST}`);
    console.log(`[Inactivity Check] Looking for players who haven't rolled dice since ${inactivityThresholdIST} (${INACTIVITY_TIMEOUT_MINUTES} minutes ago)`);
    
    // First, let's check all active players to see what we're working with
    const [allActivePlayers] = await connection.execute(
      `SELECT 
        ap.id,
        ap.playerId,
        ap.playerRole,
        ap.boardId,
        ap.flmId,
        ap.startTime,
        MAX(dr.rolledAt) AS lastDiceRoll
      FROM activePlayers ap
      LEFT JOIN diceRolls dr ON dr.playerId = ap.playerId 
        AND dr.role = ap.playerRole
        AND dr.currentBoardId = ap.boardId
        AND dr.rolledAt IS NOT NULL
      WHERE ap.isCurrentlyActive = 1
        AND ap.endTime IS NULL
      GROUP BY ap.id, ap.playerId, ap.playerRole, ap.boardId, ap.flmId, ap.startTime`,
      []
    );
    
    console.log(`[Inactivity Check] Found ${allActivePlayers.length} active player(s) total`);
    for (const player of allActivePlayers) {
      console.log(`[Inactivity Check] Active player: ${player.playerId} (${player.playerRole}) on board ${player.boardId}, startTime: ${player.startTime}, lastDiceRoll: ${player.lastDiceRoll || 'NULL'}`);
    }
    
    // Find all active players (isCurrentlyActive = 1, endTime IS NULL)
    // who have been active for at least INACTIVITY_TIMEOUT_MINUTES AND haven't rolled dice in the last INACTIVITY_TIMEOUT_MINUTES
    const [inactivePlayers] = await connection.execute(
      `SELECT DISTINCT
        ap.id,
        ap.playerId,
        ap.playerRole,
        ap.boardId,
        ap.flmId,
        ap.startTime,
        ap.endTime,
        COALESCE(
          CASE WHEN ap.playerRole = 'FLM' THEN f.flmName END,
          CASE WHEN ap.playerRole = 'MR' THEN m.mrName END,
          NULL
        ) AS playerName,
        COALESCE(
          CASE WHEN ap.playerRole = 'MR' THEN m.flmId END,
          ap.flmId
        ) AS teamFlmId,
        MAX(dr.rolledAt) AS lastDiceRoll
      FROM activePlayers ap
      LEFT JOIN flms f ON ap.playerId = f.flmId AND ap.playerRole = 'FLM'
      LEFT JOIN mrs m ON ap.playerId = m.mrId AND ap.playerRole = 'MR'
      LEFT JOIN diceRolls dr ON dr.playerId = ap.playerId 
        AND dr.role = ap.playerRole
        AND dr.currentBoardId = ap.boardId
        AND dr.rolledAt IS NOT NULL
      WHERE ap.isCurrentlyActive = 1
        AND ap.endTime IS NULL
        AND ap.startTime <= ?
      GROUP BY ap.id, ap.playerId, ap.playerRole, ap.boardId, ap.flmId, ap.startTime, ap.endTime
      HAVING lastDiceRoll IS NULL 
         OR lastDiceRoll < ?
      ORDER BY ap.boardId, ap.flmId`,
      [inactivityThresholdIST, inactivityThresholdIST]
    );
    
    if (inactivePlayers.length === 0) {
      console.log(`[Inactivity Check] No inactive players found`);
      return { success: true, inactivePlayers: [] };
    }
    
    console.log(`[Inactivity Check] Found ${inactivePlayers.length} inactive player(s)`);
    
    await connection.beginTransaction();
    
    const affectedBoards = new Set();
    const inactivePlayersByBoard = new Map();
    
    // Mark each inactive player as inactive
    for (const player of inactivePlayers) {
      const currentTime = formatISTDateTimeForSQL();
      
      // Only update endTime - isCurrentlyActive is derived/generated based on endTime
      await connection.execute(
        `UPDATE activePlayers 
         SET endTime = ?, updatedAt = ?
         WHERE id = ?`,
        [currentTime, currentTime, player.id]
      );
      
      console.log(`[Inactivity Check] Marked player ${player.playerId} (${player.playerName || 'Unknown'}) as inactive on board ${player.boardId}`);
      
      affectedBoards.add(player.boardId);
      
      // Group inactive players by board for event emission
      if (!inactivePlayersByBoard.has(player.boardId)) {
        inactivePlayersByBoard.set(player.boardId, []);
      }
      inactivePlayersByBoard.get(player.boardId).push({
        playerId: player.playerId,
        flmId: player.flmId,
        teamFlmId: player.teamFlmId,
        playerRole: player.playerRole,
        playerName: player.playerName,
        lastDiceRoll: player.lastDiceRoll
      });
    }
    
    await connection.commit();
    
    // Recompute turn state for each affected board and emit events
    for (const boardId of affectedBoards) {
      const boardInactivePlayers = inactivePlayersByBoard.get(boardId);
      
      // Recompute turn state (this will update the turn order and emit turnStateUpdate)
      const turnState = await recomputeTurnStateForBoard(io, boardId);
      
      // Emit event for each inactive player
      for (const inactivePlayer of boardInactivePlayers) {
        io.to(boardId).emit("activePlayerLeft", {
          boardId,
          playerId: inactivePlayer.playerId,
          flmId: inactivePlayer.flmId,
          turnState,
          message: `${inactivePlayer.playerName || inactivePlayer.playerId} was marked inactive due to inactivity`,
          reason: "inactivity"
        });
      }
      
      console.log(`[Inactivity Check] Recomputed turn state for board ${boardId} after marking ${boardInactivePlayers.length} player(s) inactive`);
    }
    
    return {
      success: true,
      inactivePlayers: inactivePlayers.map(p => ({
        playerId: p.playerId,
        boardId: p.boardId,
        flmId: p.flmId,
        playerName: p.playerName
      }))
    };
    
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("[Inactivity Check] Error checking inactive players:", error);
    return {
      success: false,
      inactivePlayers: [],
      error: error.message
    };
  } finally {
    if (connection) {
      try {
        connection.release();
      } catch (e) {
        console.error("[Inactivity Check] Error releasing connection:", e);
      }
    }
  }
};

/**
 * Start periodic inactivity check using cron
 * Runs every 2 minutes to check for inactive players
 * 
 * @param {Server} io - Socket.IO server instance
 * @returns {cron.ScheduledTask} Cron task that can be stopped if needed
 */
export const startInactivityCheck = (io) => {
  // Store io instance for cron job
  ioInstance = io;
  
  console.log("[Inactivity Check] Starting periodic inactivity check");
  console.log("[Inactivity Check] Schedule: Every 2 minutes");
  console.log("[Inactivity Check] Cron expression: */2 * * * *");
  
  // Run immediately on startup
  checkInactivePlayers(io).catch(err => {
    console.error("[Inactivity Check] Error in initial check:", err);
  });
  
  // Schedule cron job to run every 2 minutes
  // Cron expression: */2 * * * * means "every 2 minutes"
  const cronTask = cron.schedule("*/1 * * * *", async () => {
    if (!ioInstance) {
      console.error("[Inactivity Check] Socket.IO instance not available");
      return;
    }
    console.log(`[Inactivity Check] Cron job triggered at ${formatISTDateTimeForSQL()}`);
    await checkInactivePlayers(ioInstance).catch(err => {
      console.error("[Inactivity Check] Error in cron check:", err);
    });
  });
  
  return cronTask;
};

