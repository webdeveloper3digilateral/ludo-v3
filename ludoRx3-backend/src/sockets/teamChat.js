import db from "../config/db.js";
import { hasProfanity } from "../utils/Profanity.js";
 
// Send a chat message
export const sendTeamChat = async (io, socket, payload, ack) => {
  const safeAck = (x) => { try { ack?.(x); } catch {} };
 
  try {
    const { boardId, teamId, playerId, playerName, message } = payload;
 
    // Validation
    if (!boardId || !teamId || !playerId || !playerName || !message?.trim()) {
      return safeAck({
        ok: false,
        msg: "Missing required fields"
      });
    }
 
 
       if (hasProfanity(message)) {
      return safeAck({
        ok: false,
        msg: "Message contains inappropriate language",
      });
    }
 
    // Save to database
    const [result] = await db.execute(
      `INSERT INTO teamChats (boardId, teamId, playerId, playerName, message)
       VALUES (?, ?, ?, ?, ?)`,
      [boardId, teamId, playerId, playerName, message.trim()]
    );
 
    console.log("✅ Chat message saved, ID:", result.insertId);
 
    // ✅ FIX: Get the ACTUAL inserted message using insertId
    const [[chatMessage]] = await db.execute(
      `SELECT id, boardId, teamId, playerId, playerName, message, createdAt
       FROM teamChats
       WHERE id = ?`,
      [result.insertId]
    );
 
    // Broadcast to team room only
    const teamRoom = `board-${boardId}-team-${teamId}`;
    io.to(teamRoom).emit("newTeamChat", {
      success: true,
      data: chatMessage
    });
 
    console.log(`✅ Broadcast message:`, chatMessage);
 
    return safeAck({
      ok: true,
      msg: "Message sent",
      data: chatMessage
    });
 
  } catch (err) {
    console.error("❌ Error sending team chat:", err);
    return safeAck({
      ok: false,
      msg: "Failed to send message",
      error: err.message
    });
  }
};
 
// Get chat history when player joins
export const getTeamChatHistory = async (io, socket, payload, ack) => {
  const safeAck = (x) => { try { ack?.(x); } catch {} };
 
  try {
    const { boardId, teamId, limit = 200 } = payload; // increase limit a bit
 
    if (!boardId || !teamId) {
      return safeAck({
        ok: false,
        msg: "Missing boardId or teamId",
      });
    }
 
    const [messages] = await db.execute(
      `SELECT id, boardId, teamId, playerId, playerName, message, createdAt
       FROM teamChats
       WHERE boardId = ? AND teamId = ?
       ORDER BY createdAt ASC`,
      [boardId, teamId]
    );
 
    return safeAck({
      ok: true,
      data: messages,
    });
  } catch (err) {
    console.error("❌ Error getting chat history:", err);
    return safeAck({
      ok: false,
      msg: "Failed to get chat history",
      error: err.message,
    });
  }
};
 
 
// ===== BOARD CHAT (NEW) =====
export const sendBoardChat = async (io, socket, payload, ack) => {
  const safeAck = (x) => { try { ack?.(x); } catch {} };
 
  try {
    const { boardId, playerId, playerName, teamName, message } = payload;
 
    if (!boardId || !playerId || !playerName || !message?.trim()) {
      return safeAck({
        ok: false,
        msg: "Missing required fields"
      });
    }
 
    if (hasProfanity(message)) {
      return safeAck({
        ok: false,
        msg: "Message contains inappropriate language",
      });
    }
 
    const [result] = await db.execute(
      `INSERT INTO boardChats (boardId, playerId, playerName, teamName, message)
       VALUES (?, ?, ?, ?, ?)`,
      [boardId, playerId, playerName, teamName || null, message.trim()]
    );
 
    const [[chatMessage]] = await db.execute(
      `SELECT id, boardId, playerId, playerName, teamName, message, createdAt
       FROM boardChats
       WHERE id = ?`,
      [result.insertId]
    );
 
    // ✅ Broadcast to entire board (not just team)
    io.to(boardId).emit("newBoardChat", {
      success: true,
      data: chatMessage
    });
 
    console.log(`✅ Board message broadcast:`, chatMessage);
 
    return safeAck({
      ok: true,
      msg: "Message sent",
      data: chatMessage
    });
 
  } catch (err) {
    console.error("❌ Error sending board chat:", err);
    return safeAck({
      ok: false,
      msg: "Failed to send message",
      error: err.message
    });
  }
};
 
export const getBoardChatHistory = async (io, socket, payload, ack) => {
  const safeAck = (x) => { try { ack?.(x); } catch {} };
 
  try {
    const { boardId, limit = 200 } = payload;
 
    if (!boardId) {
      return safeAck({
        ok: false,
        msg: "Missing boardId",
      });
    }
 
    // ✅ Use direct value instead of parameter for LIMIT
    const [messages] = await db.execute(
      `SELECT id, boardId, playerId, playerName, teamName, message, createdAt
       FROM boardChats
       WHERE boardId = ?
       ORDER BY createdAt ASC
       LIMIT ${parseInt(limit)}`,  // ✅ Direct interpolation (safe because we validate it)
      [boardId]  // ✅ Only one parameter now
    );
 
    return safeAck({
      ok: true,
      data: messages,
    });
  } catch (err) {
    console.error("❌ Error getting board chat history:", err);
    return safeAck({
      ok: false,
      msg: "Failed to get chat history",
      error: err.message,
    });
  }
};
 
 
 
 
 