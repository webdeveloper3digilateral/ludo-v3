import db from "../config/db.js";
import { recomputeTurnStateForBoard } from "./turnState.js";
import { checkActivePlayerForSocket } from "../utils/checkActivePlayer.js"; 

export const playerJoined = async (io, socket, payload, ack) => {
  const safeAck = (x) => {
    try {
      ack?.(x);
    } catch {}
  };

  let connection = null;

  try {
    connection = await db.getConnection();

    const { playerId, userId } = payload ?? {};

    // ---- validation ----
    if (!playerId) {
      console.error("Validation error: Missing required fields", { playerId });
      return safeAck({
        ok: false,
        msg: "Missing required fields: playerId",
      });
    }

    // userId is the actual logged-in user's id (used for active player checking)
    // playerId is the board player id (FLM id for MRs, used for game logic)
    const actualUserId = userId || playerId;

    // ---- fetch active board for this player ----
    const [boardRows] = await connection.execute(
      `SELECT * FROM boards 
       WHERE status = 'active'
         AND (player1 = ? OR player2 = ? OR player3 = ? OR player4 = ?)
       ORDER BY startTime DESC, id DESC
       LIMIT 1`,
      [playerId, playerId, playerId, playerId]
    );

    if (boardRows.length === 0) {
      return safeAck({
        ok: false,
        msg: "Active board not found for this user",
      });
    }

    const board = boardRows[0];
    const boardId = board.id;

    const playerIds = [
      board.player1,
      board.player2,
      board.player3,
      board.player4,
    ].filter((pid) => pid && pid !== "");

    // ---- fetch pawns for this board ----
    const [pawns] = await connection.execute(
      `SELECT * FROM pawns WHERE boardId = ? ORDER BY playerId, id`,
      [board.id]
    );

    // ---- fetch players aggregation ----
    let players = [];
    let loggedInMrStats = null; // Logged-in MR's stats for bottom card display

    if (playerIds.length > 0) {
      const [playersRows] = await connection.execute(
        `SELECT
          f.flmId AS playerId,
          f.flmName AS playerName,
          COALESCE(pn.kills, 0)         AS kills,
          -- Always show team-level stats for top cards (team balance, not individual MR balance)
          f.currentDiceRollBalance AS currentDiceRollBalance,
          f.currentMoveBalance AS currentMoveBalance,
          -- MR diceRolled for display (use COALESCE to return 0 instead of NULL)
          CASE 
            WHEN ap.playerRole = 'MR' AND ap.playerId IS NOT NULL THEN COALESCE(m.diceRolled, 0)
            ELSE NULL
          END AS diceRolled,
          -- MR's total moves (from mrs table)
          CASE 
            WHEN ap.playerRole = 'MR' AND ap.playerId IS NOT NULL THEN COALESCE(m.moves, 0)
            ELSE NULL
          END AS mrMoves,
          -- MR's moves on THIS board (count from moveLogs)
          CASE 
            WHEN ap.playerRole = 'MR' AND ap.playerId IS NOT NULL THEN COALESCE(mrBoardMoves.moveCount, 0)
            ELSE NULL
          END AS mrBoardMoves,
          
          f.teamName,
          COALESCE(f.currentHeartBalance, 0) AS hearts,
       
          COALESCE(pn.moves, 0)         AS moves,
          COALESCE(pn.movesLost, 0)     AS movesLost,
          COALESCE(pn.color, '')        AS color,
          COALESCE(pn.home, 0)          AS home,
          pn.lastMovedAt                AS lastMovedAt,
          ap.playerId                   AS activePlayerId,
          COALESCE(m.mrName, flm_active.flmName) AS activePlayerName,
          COALESCE(ap.playerRole, NULL) AS activePlayerRole
        FROM boards b
        LEFT JOIN flms f
          ON f.flmId IN (b.player1, b.player2, b.player3, b.player4)

        -- aggregated pawns per player (home count + representative color + moves count)
        LEFT JOIN (
          SELECT 
            playerId, 
            boardId,
            SUM(CASE WHEN type = 'center' THEN 1 ELSE 0 END) AS home,
            SUM(kills)        AS kills,
            SUM(moves)        AS moves,
            MIN(color)        AS color,
            SUM(movesLost)    AS movesLost,
            MAX(lastMovedAt)  AS lastMovedAt
          FROM pawns
          WHERE boardId = ?
          GROUP BY playerId, boardId
        ) pn ON pn.playerId = f.flmId AND pn.boardId = b.id

        -- Get active player from activePlayers table (where isCurrentlyActive = 1)
        LEFT JOIN activePlayers ap
          ON ap.boardId = b.id
         AND ap.flmId = f.flmId
         AND ap.isCurrentlyActive = 1

        -- Join MRs table if active player is an MR
        LEFT JOIN mrs m
          ON m.mrId = ap.playerId
         AND ap.playerRole = 'MR'
         AND ap.isCurrentlyActive = 1

        -- Join FLMs table if active player is an FLM
        LEFT JOIN flms flm_active
          ON flm_active.flmId = ap.playerId
         AND ap.playerRole = 'FLM'
         AND ap.isCurrentlyActive = 1

        -- Count MR's moves on THIS board from moveLogs
        LEFT JOIN (
          SELECT playerId, boardId, COUNT(*) AS moveCount
          FROM moveLogs
          WHERE role = 'MR'
          GROUP BY playerId, boardId
        ) mrBoardMoves 
          ON mrBoardMoves.playerId = ap.playerId
         AND mrBoardMoves.boardId = b.id
         AND ap.playerRole = 'MR'

        WHERE b.id = ?
        ORDER BY pn.color`,
        [board.id, board.id]
      );

      // 🔍 DEBUG: Log player stats from playerJoined
      console.log('[playerJoined] Player stats fetched:', JSON.stringify(playersRows.map(p => ({
        playerId: p.playerId,
        activePlayerId: p.activePlayerId,
        activePlayerRole: p.activePlayerRole,
        mrBoardMoves: p.mrBoardMoves,
        moves: p.moves,
        diceRolled: p.diceRolled,
        currentDiceRollBalance: p.currentDiceRollBalance
      })), null, 2));

      // Fetch logged-in user's MR stats (if they're an MR) - always include regardless of active status
      if (actualUserId) {
        const [mrCheck] = await connection.execute(
          `SELECT mrId, flmId FROM mrs WHERE mrId = ? LIMIT 1`,
          [actualUserId]
        );
        
        if (mrCheck.length > 0) {
          const loggedInFlmId = mrCheck[0].flmId;
          // Get logged-in MR's stats: currentDiceRollBalance, moves on THIS board, and unplayed dice roll
          const [mrStats] = await connection.execute(
            `SELECT 
              COALESCE(m.currentDiceRollBalance, 0) AS currentDiceRollBalance,
              COALESCE(m.currentHeartBalance, m.hearts, 0) AS currentHeartBalance,
              COALESCE((SELECT COALESCE(SUM(actualMoves), 0) FROM moveLogs WHERE playerId = ? AND boardId = ? AND role = 'MR'), 0) AS mrBoardMoves,
              dr.diceValue AS unplayedDiceValue,
              dr.rolledAt AS unplayedDiceRolledAt
            FROM mrs m
            LEFT JOIN diceRolls dr 
              ON dr.playerId = m.mrId 
              AND dr.role = 'MR'
              AND dr.currentBoardId = ?
              AND dr.diceValue IS NOT NULL  -- Only get unplayed dice rolls
            WHERE m.mrId = ?`,
            [actualUserId, boardId, boardId, actualUserId]
          );
          
          if (mrStats.length > 0) {
            loggedInMrStats = {
              mrId: actualUserId,
              flmId: loggedInFlmId,
              currentDiceRollBalance: mrStats[0].currentDiceRollBalance,
              currentHeartBalance: mrStats[0].currentHeartBalance,
              mrBoardMoves: mrStats[0].mrBoardMoves,
              unplayedDiceValue: mrStats[0].unplayedDiceValue || null,
              unplayedDiceRolledAt: mrStats[0].unplayedDiceRolledAt || null
            };
            console.log('[playerJoined] Logged-in MR stats:', loggedInMrStats);
          }
        }
      }

      players = playersRows;
    }

    // ---- fetch dice values for this board ----
    // Dice rolls are stored per-actor (MR ID or FLM ID) with role, not per-team-slot
    // We need to join with activePlayers to get the correct actor's dice roll
    let diceValue = [];
    [diceValue] = await connection.execute(
      `SELECT
        p.playerId AS teamPlayerId,
        f.flmName,
        dr.diceValue,
        dr.rolledAt,
        dr.playerId AS actorId,
        dr.role AS actorRole,
        ap.playerId AS activePlayerId,
        ap.playerRole AS activePlayerRole
      FROM (
        -- Unpivot the player columns into rows
        SELECT id as boardId, player1 as playerId FROM boards WHERE id = ?
        UNION ALL
        SELECT id as boardId, player2 as playerId FROM boards WHERE id = ?
        UNION ALL
        SELECT id as boardId, player3 as playerId FROM boards WHERE id = ? AND player3 IS NOT NULL
        UNION ALL
        SELECT id as boardId, player4 as playerId FROM boards WHERE id = ? AND player4 IS NOT NULL
      ) p
      INNER JOIN flms f ON p.playerId = f.flmId
      -- Join with activePlayers to get the active actor (MR or FLM) for each team
      LEFT JOIN activePlayers ap 
        ON ap.boardId = p.boardId 
        AND ap.flmId = p.playerId 
        AND ap.isCurrentlyActive = 1
      -- Join diceRolls on the actor's ID (MR ID or FLM ID) and role
      LEFT JOIN diceRolls dr 
        ON dr.playerId = COALESCE(ap.playerId, p.playerId)
        AND dr.role = COALESCE(ap.playerRole, 'FLM')
        AND dr.currentBoardId = p.boardId
        AND dr.diceValue IS NOT NULL  -- Only get unplayed dice rolls (diceValue not cleared)
      ORDER BY dr.rolledAt DESC`,
      [board.id, board.id, board.id, board.id]
    );

    // ---- helper functions ----
    const getWinPosition = (pid) => {
      if (board.winner1 === pid) return 1;
      if (board.winner2 === pid) return 2;
      if (board.winner3 === pid) return 3;
      if (board.loser === pid) return 4;
      return null; // Game still in progress
    };

    const getRank = (pid, playersArr) => {
      const sorted = [...playersArr].sort((a, b) => b.moves - a.moves);
      const index = sorted.findIndex((p) => p.playerId === pid);
      return index === -1 ? null : index + 1;
    };

    // ---- socket.io room / online players handling ----

    // Get list of currently connected players BEFORE this join
    const socketsInRoom = await io.in(boardId).fetchSockets();
    const onlinePlayers = socketsInRoom.map((s) => ({
      playerId: s.playerId,
      socketId: s.id,
      joinedAt: s.joinedAt || null,
    }));

    console.log(
      `Currently ${onlinePlayers.length} player(s) online in board ${boardId}`
    );

    // Join the socket to the board room
    await socket.join(boardId);
    socket.boardId = boardId;
    socket.playerId = playerId;
    socket.userId = actualUserId; // Store actual user ID for disconnect handling
    socket.joinedAt = new Date().toISOString();

    console.log(
      `Player ${playerId} joined board ${boardId} with socket ${socket.id}`
    );

    //shivam
        try {
      let teamId = null;
 
      // Check if this player is an FLM (team leader playing the game)
      if (playerIds.includes(playerId)) {
        // This player IS an FLM (team leader)
        teamId = playerId;
      } else {
        // This player is an MR, find their FLM (team leader)
        const [[mrTeam]] = await connection.execute(
          `SELECT flmId as teamId
           FROM mrs
           WHERE mrId = ?`,
          [playerId]
        );
        teamId = mrTeam?.teamId;
      }
 
      if (teamId) {
        const teamChatRoom = `board-${boardId}-team-${teamId}`;
        await socket.join(teamChatRoom);
        socket.teamId = teamId; // Store for later use
        console.log(`Player ${playerId} joined team chat room: ${teamChatRoom}`);
      } else {
        console.warn(`Could not determine team for player ${playerId}`);
      }
    } catch (teamErr) {
      console.error("Error joining team chat room:", teamErr);
      // Don't fail the join if team chat fails
    }
 

    // Get updated room info
    const room = io.sockets.adapter.rooms.get(boardId);
    const roomSize = room ? room.size : 0;

    console.log(`Room ${boardId} now has ${roomSize} player(s)`);

    const turnState = await recomputeTurnStateForBoard(io, boardId);

    // Check active player status for this player (using actual user id, not board player id)
    const activePlayerStatus = await checkActivePlayerForSocket(boardId, actualUserId);

    // Notify others in the room (excluding the sender)
    socket.to(boardId).emit("playerJoined", {
      boardId,
      playerId,
      playerName: players.find((player) => player.playerId === playerId).playerName, 
      teamName: players.find((player) => player.playerId === playerId).teamName,
      turnState,
      socketId: socket.id,
      joinedAt: socket.joinedAt,
      message: `Player ${playerId} has joined the game`,
      totalPlayers: roomSize,
    });

    // Broadcast room update to all players in the room
    io.to(boardId).emit("roomUpdate", {
      boardId,
      playerCount: roomSize,
      turnState,
      timestamp: new Date().toISOString(),
    });

    // ---- ACK to the joining client with full data ----
    safeAck({
      ok: true,
      boardId,
      playerId,
      socketId: socket.id,
      msg: "Successfully joined game",
      onlinePlayers,
      totalPlayers: roomSize,
      turnState,
      // Active player status for view-only mode
      activePlayerStatus: {
        canPlay: activePlayerStatus.canPlay,
        isViewOnly: activePlayerStatus.isViewOnly,
        activePlayer: activePlayerStatus.activePlayer,
        message: activePlayerStatus.message,
      },
      data: {
        boardId: board.id,
        startTime: board.startTime || null,
        endTime: board.endTime || null,
        players: players.map((r) => ({
          playerId: r.playerId,
          activePlayer: r.activePlayerId
            ? {
                id: r.activePlayerId,
                name: r.activePlayerName,
                role: r.activePlayerRole,
              }
            : null,
          activePlayerId: r.activePlayerId || null,
          activePlayerName: r.activePlayerName || null,
          activePlayerRole: r.activePlayerRole || null,
          playerName: r.playerName,
          kills: Number(r.kills ?? 0),
          color: r.color,
          home: Number(r.home ?? 0),
          hearts: Number(r.hearts ?? 0),
          spades: Number(r.spades ?? 0),
          teamName: r.teamName,
          currentDiceRollBalance: Number(r.currentDiceRollBalance ?? 0),
          moves: Number(r.moves ?? 0),
          movesLost: Number(r.movesLost ?? 0),
          diamonds: Number(r.diamonds ?? 0),
          winPosition: getWinPosition(r.playerId),
          rank: getRank(r.playerId, players),
          lastMovedAt: r.lastMovedAt,
        })),
        diceValue,
        pawns,
        loggedInMrStats, // Include logged-in MR's stats for bottom card display
      },
    });
  } catch (error) {
    console.error("Error in playerJoined:", error);
    return safeAck({
      ok: false,
      msg: "Failed to join game",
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
