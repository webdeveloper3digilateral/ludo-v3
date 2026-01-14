import db from "../config/db.js";
import { formatISTDateTimeForSQL } from "../utils/istDateTime.js";

const boardTurnState = {};
const boardTurnTimers = {};
let handleTurnTimeout;

export const recomputeTurnStateForBoard = async (io, boardId) => {
  if (!boardId) return;

  // Clean up expired active players for this board before recomputing turn state
  // This ensures we're always working with current data
  const currentTimeIST = formatISTDateTimeForSQL();
  await db.execute(
    `UPDATE activePlayers 
     SET isCurrentlyActive = NULL, updatedAt = NOW()
     WHERE boardId = ?
       AND isCurrentlyActive = 1
       AND endTime IS NOT NULL
       AND endTime <= ?`,
    [boardId, currentTimeIST]
  );

  // 1) Get all currently online user IDs and player IDs for this board
  // socket.userId stores the actual logged-in user's ID (MR ID or FLM ID)
  // socket.playerId stores the board player ID (FLM ID)
  // We check both to handle edge cases where userId might not be set
  const socketsInRoom = await io.in(boardId).fetchSockets();
  const onlineUserIds = new Set();
  const onlinePlayerIds = new Set();
  
  for (const s of socketsInRoom) {
    if (s.userId) onlineUserIds.add(s.userId);
    if (s.playerId) onlinePlayerIds.add(s.playerId);
  }
  
  // Debug log to help diagnose issues
  console.log(`[recomputeTurnState] Board ${boardId}: Online userIds: [${[...onlineUserIds].join(', ')}], playerIds: [${[...onlinePlayerIds].join(', ')}]`);

  // 2) Get all board players (FLMs) and check which ones have active players (joined via "join" button)
  const [rows] = await db.execute(
    `
      SELECT 
        f.flmId AS playerId,
        ap.playerId AS activePlayerId,
        ap.playerRole AS activePlayerRole,
        ap.isCurrentlyActive,
        COALESCE(
          CASE WHEN ap.playerRole = 'MR' THEN m.currentDiceRollBalance END,
          f.currentDiceRollBalance,
          0
        ) AS currentDiceRollBalance
      FROM boards b
      JOIN flms f
          ON f.flmId IN (b.player1, b.player2, b.player3, b.player4)
      LEFT JOIN activePlayers ap
          ON ap.boardId = b.id
          AND ap.flmId = f.flmId
          AND ap.isCurrentlyActive = 1
      LEFT JOIN mrs m
          ON ap.playerRole = 'MR' AND ap.playerId = m.mrId
      WHERE b.id = ?
      `,
    [boardId]
  );

  // 3) Filter for players who:
  //    - Have an active player (isCurrentlyActive = 1) - meaning someone clicked "join"
  //    - Have dice balance > 0
  //    - AND have someone from that team online (check both userId and playerId for robustness)
  const activeTurnPlayers = rows
    .filter(
      (r) => {
        const isOnline = onlineUserIds.has(r.activePlayerId) || onlinePlayerIds.has(r.playerId);
        const hasBalance = Number(r.currentDiceRollBalance) > 0;
        const isActive = r.activePlayerId && r.isCurrentlyActive === 1 && r.activePlayerRole === 'MR';
        
        // Debug log for each player
        if (r.activePlayerId) {
          console.log(`[recomputeTurnState] Player ${r.playerId}: activePlayer=${r.activePlayerId}, isOnline=${isOnline}, hasBalance=${hasBalance}, balance=${r.currentDiceRollBalance}`);
        }
        
        return r.playerId && isActive && hasBalance && isOnline;
      }
    )
    .map((r) => r.playerId);

  let mode;
  let currentTurnPlayerId;
  let turnOrder = [];

  const prevState = boardTurnState[boardId];

  if (activeTurnPlayers.length >= 2) {
    mode = "turn";
    turnOrder = activeTurnPlayers;

    if (
      prevState &&
      prevState.currentTurnPlayerId &&
      activeTurnPlayers.includes(prevState.currentTurnPlayerId)
    ) {
      currentTurnPlayerId = prevState.currentTurnPlayerId;
    } else {
      currentTurnPlayerId = activeTurnPlayers[0];
    }
  } else {
    mode = "free";
    turnOrder = activeTurnPlayers;
    currentTurnPlayerId = null;
  }

  boardTurnState[boardId] = { mode, currentTurnPlayerId, turnOrder };

  io.to(boardId).emit("turnStateUpdate", {
    boardId,
    mode,
    currentTurnPlayerId,
    turnOrder,
  });

  // ⬇️ NEW TIMER SUPPORT
  if (mode !== "turn") {
    // no strict turn => no timer
    clearTurnTimer(boardId);
  } else {
    const turnChanged =
      !prevState ||
      prevState.mode !== "turn" ||
      prevState.currentTurnPlayerId !== currentTurnPlayerId;

    if (turnChanged) {
      startTurnTimer(io, boardId);
    }
  }

  return boardTurnState[boardId];
};

handleTurnTimeout = async (io, boardId) => {
  const state = boardTurnState[boardId];
  if (!state || state.mode !== "turn") return;

  const { currentTurnPlayerId, turnOrder } = state;
  if (!currentTurnPlayerId || !turnOrder || turnOrder.length === 0) {
    clearTurnTimer(boardId);
    return;
  }

  const timedOutPlayerId = currentTurnPlayerId;
  // console.log(`⏰ Turn timed out for player ${timedOutPlayerId} on board ${boardId}`);

  // Compute next player in order
  let idx = turnOrder.indexOf(currentTurnPlayerId);
  if (idx === -1) idx = 0;
  const nextIdx = (idx + 1) % turnOrder.length;
  const nextPlayerId = turnOrder[nextIdx];

  state.currentTurnPlayerId = nextPlayerId;
  boardTurnState[boardId] = state;

  // Notify clients that we auto-skipped someone
  io.to(boardId).emit("turnTimedOut", {
    boardId,
    timedOutPlayerId,
    nextPlayerId,
  });

  // And send updated turn state
  io.to(boardId).emit("turnStateUpdate", {
    boardId,
    mode: state.mode,
    currentTurnPlayerId: state.currentTurnPlayerId,
    turnOrder: state.turnOrder,
  });

  // Start timer for the next player
  startTurnTimer(io, boardId);
};


export const canPlayerAct = async (io, boardId, playerId, actualUserId = null, actualUserRole = "FLM") => {
  if (!boardId || !playerId) {
    return { ok: false, reason: "INVALID_DATA" };
  }

  if (!boardTurnState[boardId]) {
    await recomputeTurnStateForBoard(io, boardId);
  }
  const state = boardTurnState[boardId];

  // Use the actual actor's balance (MR or FLM) while keeping the board slot as FLM
  let balance = 0;
  if (actualUserId && actualUserRole === "MR") {
    const [[mrRow]] = await db.execute(
      `SELECT COALESCE(currentDiceRollBalance, 0) AS balance
       FROM mrs
       WHERE mrId = ?`,
      [actualUserId]
    );
    balance = Number(mrRow?.balance ?? 0);
  } else {
    const [[flmRow]] = await db.execute(
      `SELECT COALESCE(currentDiceRollBalance, 0) AS balance
       FROM flms
       WHERE flmId = ?`,
      [playerId]
    );
    balance = Number(flmRow?.balance ?? 0);
  }

  // Check if player has an unplayed dice roll (even if balance is 0)
  // Only consider unplayed dice if the player is currently online; avoids offline dice blocking others
  const actorIdForDiceCheck = (actualUserId && actualUserRole === "MR") ? actualUserId : playerId;
  const socketsInRoom = await io.in(boardId).fetchSockets();
  const onlineUserIds = new Set();
  for (const s of socketsInRoom) {
    if (s.userId) onlineUserIds.add(s.userId);
  }
  const isPlayerOnline = onlineUserIds.has(actorIdForDiceCheck);

  let hasUnplayedDice = false;
  if (isPlayerOnline) {
    const [unplayedDice] = await db.execute(
      `SELECT diceValue FROM diceRolls 
       WHERE playerId = ? AND role = ? AND currentBoardId = ? AND diceValue IS NOT NULL`,
      [actorIdForDiceCheck, actualUserRole || "MR", boardId]
    );
    hasUnplayedDice = unplayedDice && unplayedDice.length > 0 && unplayedDice[0].diceValue != null;
  }

  //  // Allow moves if balance > 0 OR if player has an unplayed dice roll
  //  if (balance <= 0 && (!unplayedDice || unplayedDice.length === 0 || unplayedDice[0].diceValue == null)) {
  // Allow moves if balance > 0 OR if player has an unplayed dice roll (and is online)
  if (balance <= 0 && !hasUnplayedDice) {
    return { ok: false, reason: "NO_BALANCE" };
  }

  // ✅ ADD THIS: Check if player has finished all 4 pawns
  const [[finishedCheck]] = await db.execute(
    `SELECT COUNT(*) as finishedCount 
     FROM pawns 
     WHERE playerId = ? AND boardId = ? AND type = 'center'`,
    [playerId, boardId]
  );

  if (finishedCheck?.finishedCount === 4) {
    return {
      ok: false,
      reason: "PLAYER_FINISHED",
      msg: "You have finished the game"
    };
  }
  // ✅ END OF NEW CODE

  if (!state || state.mode === "free") {
    console.log(`[canPlayerAct] Board ${boardId}: Player ${playerId} can act (FREE_MODE)`);
    return { ok: true, reason: "FREE_MODE" };
  }

  if (state.currentTurnPlayerId !== playerId) {
    console.log(`[canPlayerAct] Board ${boardId}: Player ${playerId} blocked - NOT_YOUR_TURN. Current turn: ${state.currentTurnPlayerId}, turnOrder: [${state.turnOrder?.join(', ')}]`);
    
    // 🔥 Clear any stuck diceValue for this player if it's not their turn
    // This prevents stuck dice when turn state changes but diceValue wasn't cleared
    if (isPlayerOnline && hasUnplayedDice) {
      console.log(`[canPlayerAct] Clearing stuck diceValue for ${actorIdForDiceCheck} (not their turn)`);
      await db.execute(
        `UPDATE diceRolls SET diceValue = NULL 
         WHERE playerId = ? AND role = ? AND currentBoardId = ? AND diceValue IS NOT NULL`,
        [actorIdForDiceCheck, actualUserRole || "MR", boardId]
      );
    }
    
    return { ok: false, reason: "NOT_YOUR_TURN" };
  }

  console.log(`[canPlayerAct] Board ${boardId}: Player ${playerId} can act (TURN_OK)`);
  return { ok: true, reason: "TURN_OK" };
};


export const advanceTurnAfterMove = async (io, boardId, lastPlayerId, diceValue) => {
  if (!boardId || !lastPlayerId) return;

  const state = await recomputeTurnStateForBoard(io, boardId);
  if (!state || state.mode !== "turn") {
    clearTurnTimer(boardId); // no strict turn
    return;
  }

  const { turnOrder } = state;
  if (!turnOrder || turnOrder.length === 0) {
    clearTurnTimer(boardId);
    return;
  }

  // 🔥 Clear diceValue for the previous player when turn advances (unless they rolled a 6)
  // BUT only if they are currently online - preserve diceValue for offline players
  // This prevents stuck dice values when turn changes, while preserving dice for rejoin
  if (diceValue !== 6) {
    // Get the FLM ID and find all active players (MRs) for that team
    const [activePlayers] = await db.execute(
      `SELECT playerId, playerRole FROM activePlayers 
       WHERE boardId = ? AND flmId = ? AND isCurrentlyActive = 1`,
      [boardId, lastPlayerId]
    );
    
    // Check which players are currently online
    const socketsInRoom = await io.in(boardId).fetchSockets();
    const onlineUserIds = new Set();
    for (const s of socketsInRoom) {
      if (s.userId) onlineUserIds.add(s.userId);
    }
    
    // Clear diceValue ONLY for online players - offline players keep their dice for rejoin
    for (const ap of activePlayers) {
      const isPlayerOnline = onlineUserIds.has(ap.playerId);
      if (isPlayerOnline) {
        // Player is online but turn advanced - clear their dice (they should have made a move)
        await db.execute(
          `UPDATE diceRolls SET diceValue = NULL 
           WHERE playerId = ? AND role = ? AND currentBoardId = ? AND diceValue IS NOT NULL`,
          [ap.playerId, ap.playerRole, boardId]
        );
      }
      // If player is offline, keep diceValue so they can make move when they rejoin
    }
  }

  if (diceValue === 6 && turnOrder.includes(lastPlayerId)) {
    state.currentTurnPlayerId = lastPlayerId;
  } else {
    let idx = turnOrder.indexOf(lastPlayerId);
    if (idx === -1) idx = 0;
    const nextIdx = (idx + 1) % turnOrder.length;
    state.currentTurnPlayerId = turnOrder[nextIdx];
  }

  boardTurnState[boardId] = state;

  io.to(boardId).emit("turnStateUpdate", {
    boardId,
    mode: state.mode,
    currentTurnPlayerId: state.currentTurnPlayerId,
    turnOrder: state.turnOrder,
  });

  // ⬇️ NEW: start 30s timer for whoever now has the turn
  startTurnTimer(io, boardId);
};

export const clearTurnTimer = (boardId) => {
  const existing = boardTurnTimers[boardId];
  if (existing) {
    clearTimeout(existing);
    delete boardTurnTimers[boardId];
  }
};

// Start (or restart) a 30s timer for the current turn player
export const startTurnTimer = (io, boardId) => {
  clearTurnTimer(boardId);

  const state = boardTurnState[boardId];
  if (!state || state.mode !== "turn" || !state.currentTurnPlayerId) return;

  boardTurnTimers[boardId] = setTimeout(() => {
    handleTurnTimeout(io, boardId);
  }, 30_000); // 30 seconds
};