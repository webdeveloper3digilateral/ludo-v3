import express from "express";
import {
  checkActivePlayer,
  setActivePlayer,
  endActivePlayer,
  getActivePlayers,
  getActivePlayerHistory,
} from "../controllers/activePlayerControllers.js";

const router = express.Router();

// Check if a player can play on a board (returns view-only status)
// POST /api/active-player/check
// Body: { boardId, playerId, flmId? }
router.post("/check", checkActivePlayer);

// Set a player as active for a board
// POST /api/active-player/set
// Body: { boardId, playerId, playerRole?, teamName?, endTime? }
router.post("/set", setActivePlayer);

// End active player session
// POST /api/active-player/end
// Body: { boardId, playerId?, flmId? }
router.post("/end", endActivePlayer);

// Get all active players for a board
// GET /api/active-player/board/:boardId
router.get("/board/:boardId", getActivePlayers);

// Get active player history
// GET /api/active-player/history?boardId=&playerId=&flmId=
router.get("/history", getActivePlayerHistory);

export default router;

