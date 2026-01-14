import db from "../config/db.js";
import { getSocketInstance } from "../utils/socketInstance.js"; // ✅ Add this import

/**
 * Creates a notification for ALL players in the same board
 * @param {number} boardId - The board ID
 * @param {string} actorPlayerId - Player who performed the action (MR or FLM ID)
 * @param {string} actorRole - Role of the actor ("MR" or "FLM")
 * @param {string} type - Type of notification
 * @param {string} message - Human-readable message
 * @param {object} metadata - Additional data
 */
export const createNotification = async (
  boardId,
  actorPlayerId,
  actorRole,
  type,
  message,
  metadata = {}
) => {
  try {
    // Get all players in this board
    const [boardPlayers] = await db.execute(
      `SELECT player1, player2, player3, player4 FROM boards WHERE id = ?`,
      [boardId]
    );

    if (!boardPlayers.length) return;

    const board = boardPlayers[0];
    const allPlayerIds = [
      board.player1,
      board.player2,
      board.player3,
      board.player4,
    ].filter((id) => id !== null);

    // ✅ Get actor's name based on role
    let actorName = "Unknown Player";
    let teamName = "Unknown Team";

    if (actorRole === "MR") {
      // Fetch MR name and their team name
      const [[mrData]] = await db.execute(
        `SELECT m.mrName, f.teamName
         FROM mrs m
         JOIN flms f ON m.flmId = f.flmId
         WHERE m.mrId = ?`,
        [actorPlayerId]
      );
     
      if (mrData) {
        actorName = mrData.mrName;
        teamName = mrData.teamName;
      }
    } else if (actorRole === "FLM") {
      // Fetch FLM name
      const [[flmData]] = await db.execute(
        `SELECT flmName, teamName FROM flms WHERE flmId = ?`,
        [actorPlayerId]
      );
     
      if (flmData) {
        actorName = flmData.flmName;
        teamName = flmData.teamName;
      }
    }

    // ✅ Replace placeholder in message with actual actor name
    const finalMessage = message.replace(/\{actorName\}/g, actorName);

    // Insert notification for each player in the board
    const values = allPlayerIds.map((playerId) => [
      boardId,
      playerId,
      teamName, // Team name for grouping/display
      type,
      finalMessage,
      JSON.stringify({
        ...metadata,
        actorId: actorPlayerId,
        actorName: actorName,
        actorRole: actorRole,
      }),
    ]);

    const placeholders = values.map(() => "(?, ?, ?, ?, ?, ?)").join(", ");

    const [result] = await db.execute(
      `INSERT INTO notifications (boardId, playerId, teamName, type, message, metadata)
       VALUES ${placeholders}`,
      values.flat()
    );

    console.log(`✅ Notification created: ${type} by ${actorName} (${actorRole}) for board ${boardId}`);

    // ✅ CREATE NOTIFICATION OBJECT AND EMIT VIA SOCKET
const notification = {
  id: result.insertId,
  boardId,
  playerId: actorPlayerId,
  teamName,
  type,
  message: finalMessage,
  metadata: {
    ...metadata,
    actorId: actorPlayerId,
    actorName: actorName,
    actorRole: actorRole,
  },
  isRead: false,
  createdAt: new Date().toISOString(), // ✅ Keep full ISO format with timezone
  // This will be like: "2026-01-03T13:52:47.000Z"
};

    // ✅ Emit to all clients on this board
    const io = getSocketInstance();
    if (io) {
      console.log(`🔔 Emitting notification to board ${boardId}:`, finalMessage);
      console.log("Board ID type:", typeof boardId, "Value:", boardId);
      io.to(boardId).emit("newNotification", notification);
    }

  } catch (err) {
    console.error("❌ Error creating notification:", err);
  }
};
