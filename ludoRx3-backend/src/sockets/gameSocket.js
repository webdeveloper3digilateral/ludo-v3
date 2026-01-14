import { playerJoined } from "./playerJoined.js";
import { rollDice } from "./rollDice.js";
import { movePawn } from "./movePawn.js";
import { recomputeTurnStateForBoard } from "./turnState.js";
import { givePawnHeart } from "./givePawnHeart.js";
import db from "../config/db.js"; // ✅ Add this import
import { selectDice } from "./selectDice.js";

import {
  sendTeamChat,
  getTeamChatHistory,
  sendBoardChat,
  getBoardChatHistory,
} from "./teamChat.js";

import { playerLeft } from "./playerLeft.js";
import { joinGameAsActive } from "./joinGameAsActive.js";
import { autoMovePawn } from "./autoMovePawn.js";

export default function gameSocket(io) {
  io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    socket.on("joinGame", (payload, ack) => {
      playerJoined(io, socket, payload, ack);
    });

    socket.on("selectDice", (payload, ack) => {
      selectDice(io, socket, payload, ack);
    });

    // socket.on("rollDice", (payload, ack) => {
    //   rollDice(io, socket, payload, ack);
    // });

    socket.on("movePawn", (payload, ack) => {
      movePawn(io, socket, payload, ack);
    });

    socket.on("givePawnHeart", (payload, ack) => {
      givePawnHeart(io, socket, payload, ack);
    });

    // ✅ NEW: Team chat events
    socket.on("sendTeamChat", (payload, ack) => {
      sendTeamChat(io, socket, payload, ack);
    });

    socket.on("getTeamChatHistory", (payload, ack) => {
      getTeamChatHistory(io, socket, payload, ack);
    });

    // ✅ NEW: Board chat
    socket.on("sendBoardChat", (payload, ack) =>
      sendBoardChat(io, socket, payload, ack)
    );
    socket.on("getBoardChatHistory", (payload, ack) =>
      getBoardChatHistory(io, socket, payload, ack)
    );

    socket.on("playerLeft", (payload, ack) => {
      playerLeft(io, socket, payload, ack);
    });

    socket.on("joinGameAsActive", (payload, ack) => {
      joinGameAsActive(io, socket, payload, ack);
    });

    socket.on("autoMovePawn", (payload, ack) => {
      autoMovePawn(io, socket, payload, ack);
});

    // Spectator mode - join room to receive updates without being a player
    socket.on("joinRoom", async (payload, ack) => {
      const { boardId, isSpectator } = payload || {};
      if (!boardId) {
        if (typeof ack === "function") {
          ack({ ok: false, msg: "boardId is required" });
        }
        return;
      }

      // Join the board room
      await socket.join(boardId);
      socket.boardId = boardId;
      socket.isSpectator = isSpectator === true;

      console.log(`Spectator joined board ${boardId} with socket ${socket.id}`);

      if (typeof ack === "function") {
        ack({ ok: true, msg: `Joined room ${boardId} as spectator` });
      }
    });

    // Leave spectator room
    socket.on("leaveRoom", async (payload) => {
      const { boardId } = payload || {};
      if (boardId) {
        await socket.leave(boardId);
        console.log(`Spectator left board ${boardId} with socket ${socket.id}`);
      }
    });

    // Handle disconnection
    socket.on("disconnect", async () => {
      // Skip player left handling for spectators
      if (socket.isSpectator) {
        console.log(`Spectator disconnected from board ${socket.boardId}`);
        return;
      }

      if (socket.boardId && socket.playerId) {
        // Call playerLeft handler to update endTime if endTime IS NULL
        try {
          await playerLeft(
            io,
            socket,
            {
              boardId: socket.boardId,
              playerId: socket.playerId,
              userId: socket.userId || socket.playerId,
            },
            () => {}
          );
        } catch (err) {
          console.error("Error handling player leave on disconnect:", err);
        }

        // Notify others that player left
        socket.to(socket.boardId).emit("playerLeft", {
          boardId: socket.boardId,
          playerId: socket.playerId,
          socketId: socket.id,
        });

        console.log(`Player ${socket.playerId} left board ${socket.boardId}`);
        // 🔁 Recompute turn state after someone leaves
        try {
          await recomputeTurnStateForBoard(io, socket.boardId);
        } catch (err) {
          console.error("Error recomputing turn state on disconnect:", err);
        }
      }
    });

    // ✅ NEW: Handle dice value usage
    socket.on(
      "useDiceValue",
      async ({ boardId, playerId, usedValue, uploadId }) => {
        try {
          const connection = await db.getConnection();

          // Mark this upload as used
          await connection.execute(
            `UPDATE uploads 
   SET isUsed = 1
   WHERE id = ?`, // ✅ Removed trailing comma
            [uploadId]
          );

          // Get next unused dice value for this MR
          const [nextDice] = await connection.execute(
            `SELECT id, diceValue, dateOfUpload, timeOfUpload, type, points, diceRollBalance
       FROM uploads
       WHERE mrId = ?
         AND status = 'approved'
         AND isUsed = 0
       ORDER BY dateOfUpload ASC, timeOfUpload ASC
       LIMIT 1`,
            [playerId]
          );

          // Send new dice value back to player
          socket.emit("newDiceValue", {
            diceValue: nextDice.length > 0 ? nextDice[0].diceValue : null,
          });

          console.log(
            "✅ Dice used:",
            usedValue,
            "Next dice:",
            nextDice[0]?.diceValue
          );

          connection.release();
        } catch (err) {
          console.error("❌ Error using dice:", err);
        }
      }
    );

    socket.on("disconnecting", () => {
      // This fires before the socket leaves rooms
      const rooms = Array.from(socket.rooms);
      console.log(`Socket ${socket.id} is leaving rooms:`, rooms);
    });
  });
}
