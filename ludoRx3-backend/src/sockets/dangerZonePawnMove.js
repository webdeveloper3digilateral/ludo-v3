import db from "../config/db.js";
import handleDangerZoneMove from "../utils/handleDangerZoneMove.js";


export const dangerZonePawnMove = async (io, socket, payload, ack) => {
  const safeAck = (x) => { try { ack?.(x); } catch {} };
  let conn = null;


  try {
    const { boardId, pawnId, playerId } = payload ?? {};


    if (!boardId || !pawnId || !playerId) {
      console.error("Missing required fields", { boardId, pawnId, playerId });
      return safeAck({
        ok: false,
        msg: "Missing required fields: boardId, pawnId, or playerId",
      });
    }


    try {
      conn = await db.getConnection();
    } catch (connErr) {
      console.error("DB connection error:", connErr);
      return safeAck({
        ok: false,
        msg: "Failed to establish database connection",
        error: connErr.message,
      });
    }


    try {
      await conn.beginTransaction();


      // 1) Load pawn + its FLM
      const [[pawnRow]] = await conn.execute(
        `SELECT * FROM pawns WHERE id = ? AND boardId = ?`,
        [pawnId, boardId]
      );


      if (!pawnRow) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "Pawn not found for this board" });
      }


      if (pawnRow.playerId !== playerId) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "You cannot move this pawn" });
      }


      const [[flmBeforeMove]] = await conn.execute(
        `SELECT currentDiceRollBalance, currentMoveBalance, moves, kills, flmId
           FROM flms
          WHERE flmId = ?`,
        [playerId]
      );


      if (!flmBeforeMove) {
        await conn.rollback();
        return safeAck({ ok: false, msg: "FLM row not found" });
      }


      // 2) Apply danger zone movement
      const { newPosition, movesLost } = handleDangerZoneMove(
        pawnRow.currentPosition
      );


      // No danger? bail out gracefully
      if (
        movesLost <= 0 ||
        !newPosition ||
        newPosition === pawnRow.currentPosition
      ) {
        await conn.rollback();
        return safeAck({
          ok: true,
          msg: "No danger-zone move applied",
          data: null,
        });
      }


      // Track affected player IDs for FLM updates
      const affectedPlayerIds = new Set([playerId]);
      const changedPawnIds = new Set([pawnId]);


      // 3) Update pawn going backwards
      await conn.execute(
        `UPDATE pawns 
           SET prevPosition = ?,
               currentPosition = ?,
               moves = GREATEST(moves - ?, 0),
               movesLost = movesLost + ?,
               lastMovedAt = CURRENT_TIMESTAMP(3)
         WHERE id = ?`,
        [
          String(pawnRow.currentPosition ?? ""),
          String(newPosition),
          movesLost,
          movesLost,
          pawnId,
        ]
      );


      // 4) Update moves lost for FLM (always use FLM stats regardless of who is playing)
      // playerId is always the FLM id for the team
      await conn.execute(
        `UPDATE flms
            SET moves = GREATEST(moves - ?, 0),
                currentMoveBalance = GREATEST(currentMoveBalance - ?, 0)
          WHERE flmId = ?`,
        [movesLost, movesLost, playerId]
      );


      // 5) Re-fetch pawns AFTER backward move to check for collision
      const [pawnsAfterMove] = await conn.execute(
        `SELECT * FROM pawns WHERE boardId = ?`,
        [boardId]
      );


      const backwardPawn = pawnsAfterMove.find((p) => p.id === pawnId);


      // ===== 🔥 CAPTURE LOGIC FOR DANGER-ZONE BACKWARD MOVE =====
      let hasCaptured = false;
      let capturedPawnIds = [];
      let kills = 0;
      let captureLogs = [];


      // Find any pawn already on that cell, different color/player, not base/center
      const capturerPawn = pawnsAfterMove.find(
        (p) =>
          p.currentPosition === backwardPawn.currentPosition &&
          p.id !== pawnId &&
          p.playerId !== backwardPawn.playerId && // opponent
          p.type !== "base" &&
          p.type !== "center" &&
          Number(p.isSafe) !== 1
      );


      if (capturerPawn) {
        // Add capturer player to affected players
        affectedPlayerIds.add(capturerPawn.playerId);


        // In this scenario:
        //  - capturerPawn = pawn that was already there
        //  - backwardPawn = pawn that moved back and gets captured


        const capturedPawn = backwardPawn;
        const capturedPlayerId = capturedPawn.playerId;
        const capturedFromPos = String(capturedPawn.currentPosition ?? "0");


        // get FLM rows of capturer and captured
        const [[capturedFlmBefore]] = await conn.execute(
          `SELECT currentDiceRollBalance, currentMoveBalance
             FROM flms
            WHERE flmId = ?`,
          [capturedPlayerId]
        );


        hasCaptured = true;
        capturedPawnIds = [capturedPawn.id];
        kills = 1;


        if (capturedPawn.hasHeart !== 1) {
          // 🟥 Standard capture: send backward pawn to base


          // a) reset captured pawn to base
          const [capturedPawnUpdateResult] = await conn.execute(
            `UPDATE pawns
                SET type = 'base',
                    prevPosition = ?,
                    currentPosition = '0',
                    movesLost = movesLost + ?,
                    moves = 0,
                    isSafe = 1,
                    hasHeart = 0
              WHERE id = ?`,
            [capturedFromPos, capturedPawn.moves, capturedPawn.id]
          );


          // b) capturer pawn gains those moves
          const [capturerPawnUpdateResult] = await conn.execute(
            `UPDATE pawns
                SET moves = moves + ?
              WHERE id = ?`,
            [capturedPawn.moves, capturerPawn.id]
          );


          // c) captured FLM loses move balance (moves lost - always use FLM stats)
          const [capturedFlmUpdateResult] = await conn.execute(
            `UPDATE flms
                SET currentMoveBalance = GREATEST(currentMoveBalance - ?, 0)
              WHERE flmId = ?`,
            [capturedPawn.moves, capturedPlayerId]
          );


          // d) capturer FLM gains moves earned + move balance + kills + dice bonus (always use FLM stats)
          const [capturerFlmUpdateResult] = await conn.execute(
            `UPDATE flms
                SET currentMoveBalance = currentMoveBalance + ?,
                    moves = moves + ?,
                    kills = kills + ?,
                    currentDiceRollBalance = currentDiceRollBalance + 1
              WHERE flmId = ?`,
            [capturedPawn.moves, capturedPawn.moves, kills, capturerPawn.playerId]
          );


          if (
            capturedPawnUpdateResult.affectedRows === 0 ||
            capturerPawnUpdateResult.affectedRows === 0 ||
            capturedFlmUpdateResult.affectedRows === 0 ||
            capturerFlmUpdateResult.affectedRows === 0
          ) {
            throw new Error(
              `Failed to reset captured pawn or update FLMs for danger-zone capture`
            );
          }


          // e) log for captured pawn (similar to movePawn "gotCaptured" log)
          const movesLostLog = -Math.abs(capturedPawn.moves);
          captureLogs.push([
            boardId,
            capturedPlayerId,
            capturedPawn.id,
            null, // diceValue
            capturedFromPos,
            "0",
            0, // hasCaptured
            1, // gotCaptured
            null, // capturedPawnIds
            movesLostLog,
            capturedFlmBefore.currentMoveBalance,
            capturedFlmBefore.currentDiceRollBalance,
          ]);

          // 🔥 NEW: Auto-unlock logic for captured player in danger zone
          // Check if all their pawns are now in base (no main pawns)
          const [[capturedPlayerStatus]] = await conn.execute(
            `SELECT 
              NOT EXISTS (SELECT 1 FROM pawns WHERE playerId = ? AND boardId = ? AND type = 'main') as noMainPawns,
              EXISTS (SELECT 1 FROM pawns WHERE playerId = ? AND boardId = ? AND type = 'base') as hasBasePawns
            `,
            [capturedPlayerId, boardId, capturedPlayerId, boardId]
          );

          // If captured player has no main pawns AND has base pawns, unlock one
          if (capturedPlayerStatus.noMainPawns === 1 && capturedPlayerStatus.hasBasePawns === 1) {
            // Get the start position for this captured player's color
            const homeAreaIdByColor = {
              blue: 1,
              red: 2,
              green: 3,
              yellow: 4,
            };
            const capturedPlayerStartPosition = `cell-area-${homeAreaIdByColor[capturedPawn.color]}-id-14`;

            const [unlockedResult] = await conn.execute(
              `UPDATE pawns 
              SET type = 'main', prevPosition = '0', currentPosition = ?, lastMovedAt = CURRENT_TIMESTAMP(3)
              WHERE playerId = ? AND boardId = ? AND type = 'base'
              LIMIT 1`,
              [capturedPlayerStartPosition, capturedPlayerId, boardId]
            );

            if (unlockedResult.affectedRows > 0) {
              // Get the unlocked pawn to add to changedPawnIds
              const [[unlockedPawn]] = await conn.execute(
                `SELECT id FROM pawns 
                WHERE playerId = ? AND boardId = ? AND type = 'main' AND currentPosition = ?
                ORDER BY lastMovedAt DESC LIMIT 1`,
                [capturedPlayerId, boardId, capturedPlayerStartPosition]
              );
              
              if (unlockedPawn?.id) {
                changedPawnIds.add(unlockedPawn.id);
                console.log(`🔓 Auto-unlocked pawn ${unlockedPawn.id} for captured player ${capturedPlayerId} in danger zone`);
              }
            }
          }
        } else {
          // 🟨 Pawn had a heart → only remove heart, keep it in place
          const [capturedPawnUpdateResult] = await conn.execute(
            `UPDATE pawns
                SET hasHeart = 0
              WHERE id = ?`,
            [capturedPawn.id]
          );


          if (capturedPawnUpdateResult.affectedRows === 0) {
            throw new Error(
              `Failed to remove heart from pawn with id=${capturedPawn.id}`
            );
          }


          // No gotCaptured log row in this branch (optional: you can add one if you like)
        }


        // f) update kills for capturer pawn
        const [pawnKillUpdate] = await conn.execute(
          `UPDATE pawns
              SET kills = kills + ?
            WHERE id = ?`,
          [kills, capturerPawn.id]
        );


        if (pawnKillUpdate.affectedRows === 0) {
          throw new Error(
            `Failed to update kills for capturer pawnId=${capturerPawn.id}`
          );
        }

        // Add capturer pawn to changed pawns
        changedPawnIds.add(capturerPawn.id);
        
        // Track affected players for captured pawns
        affectedPlayerIds.add(capturedPlayerId);
      }


      // ===== END CAPTURE BLOCK =====


      // 6) Create moveLog for the backward move itself
      const logRows = [
        [
          boardId,
          playerId,
          pawnId,
          null, // diceValue: this move is from danger, not direct dice click
          String(pawnRow.currentPosition ?? null),
          String(newPosition ?? null),
          0, // hasCaptured (this pawn didn't capture anyone)
          hasCaptured ? 1 : 0, // gotCaptured? maybe yes if capturer captured it immediately
          hasCaptured ? JSON.stringify(capturedPawnIds) : null,
          -movesLost, // actualMoves: negative because you lost progress
          flmBeforeMove.currentMoveBalance,
          flmBeforeMove.currentDiceRollBalance,
        ],
        ...captureLogs,
      ];


      if (logRows.length) {
        const placeholders = logRows
          .map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .join(", ");
        await conn.execute(
          `INSERT INTO moveLogs
             (boardId, playerId, pawnId, diceValue, fromPosition, toPosition, hasCaptured, gotCaptured, capturedPawnIds, actualMoves, prevMoveBalance, atDiceRollBalance)
           VALUES ${placeholders}`,
          logRows.flat()
        );
      }


      await conn.commit();


      // ========= Build & broadcast delta =========
      // changedPawnIds already includes: pawnId, capturedPawnIds, capturerPawn.id, and any unlocked pawn


      let updatedPawns = [];
      if (changedPawnIds.size > 0) {
        const pawnPlaceholders = Array.from(changedPawnIds)
          .map(() => "?")
          .join(", ");
        const [pawnsRows] = await conn.execute(
          `SELECT 
              id, boardId, playerId, type, color, moves, movesLost, prevPosition, currentPosition, 
              isSafe, kills, hasHeart
           FROM pawns
           WHERE id IN (${pawnPlaceholders})`,
          Array.from(changedPawnIds)
        );


        updatedPawns = pawnsRows.map((r) => ({
          id: r.id,
          boardId: r.boardId,
          playerId: r.playerId,
          type: r.type,
          color: r.color,
          prevPosition: String(r.prevPosition ?? ""),
          currentPosition: String(r.currentPosition ?? ""),
          isSafe: Number(r.isSafe ?? 0),
          hasHeart: Number(r.hasHeart ?? 0),
          moves: Number(r.moves ?? 0),
          movesLost: Number(r.movesLost ?? 0),
          kills: Number(r.kills ?? 0),
        }));
      }


      // Fetch updated FLM data for all affected players
      let updatedPlayers = [];
      if (affectedPlayerIds.size > 0) {
        const playerPlaceholders = Array.from(affectedPlayerIds)
          .map(() => "?")
          .join(", ");
        const [flmRows] = await db.execute(
          `
          SELECT
            f.flmId AS playerId,
            f.flmName AS playerName,
            COALESCE(pn.kills, 0)         AS kills,
            f.currentDiceRollBalance,
            f.currentMoveBalance,
            
            f.teamName,
            COALESCE(f.currentHeartBalance, 0) AS hearts,
           
            COALESCE(pn.moves, 0)         AS moves,
            COALESCE(pn.movesLost, 0)     AS movesLost,
            COALESCE(pn.color, '')        AS color,
            COALESCE(pn.home, 0)          AS home,
            pn.lastMovedAt                AS lastMovedAt,
            dr.activePlayerId             AS activePlayerId,
            m.mrName                      AS activePlayerName,
            m.role                        AS activePlayerRole
          FROM boards b
          -- tie the board
          INNER JOIN flms f
            ON f.flmId IN (b.player1, b.player2, b.player3, b.player4)


          -- aggregated pawns per player (home count + representative color + moves count + last move time)
          LEFT JOIN (
            SELECT 
              playerId, 
              boardId,
              SUM(CASE WHEN type = 'center' THEN 1 ELSE 0 END) AS home,
              SUM(kills)        AS kills,
              SUM(moves)        AS moves,
              MIN(color)        AS color,
              SUM(movesLost)    AS movesLost,
              MAX(lastMovedAt)      AS lastMovedAt
            FROM pawns
            WHERE boardId = ?
            GROUP BY playerId, boardId
          ) pn 
            ON pn.playerId = f.flmId 
          AND pn.boardId = b.id


          -- diceRolls join on currentBoardId + playerId
          LEFT JOIN diceRolls dr
            ON dr.currentBoardId = b.id
          AND dr.playerId       = f.flmId


          LEFT JOIN mrs m
            ON m.mrId = dr.activePlayerId


          WHERE b.id = ?
            AND f.flmId IN (${playerPlaceholders})
          ORDER BY pn.color;


          `,
          [boardId, boardId, ...Array.from(affectedPlayerIds)] 
        );


        // We'll also need board winners to compute winPosition for these players
        const [boardRows] = await db.execute(
          `SELECT winner1, winner2, winner3, loser FROM boards WHERE id = ?`,
          [boardId]
        );
        const board = boardRows[0] ?? {};


        const getWinPosition = (pid) => {
          if (board.winner1 === pid) return 1;
          if (board.winner2 === pid) return 2;
          if (board.winner3 === pid) return 3;
          if (board.loser === pid)  return 4;
          return null;
        };


        const getRank = (playerId, players) => {
          // players: array of objects -> { playerId, moves }


          // Sort players by moves DESC (higher moves = better rank)
          const sorted = [...players].sort((a, b) => b.moves - a.moves);


          // Find the index of this player in sorted list
          const index = sorted.findIndex(p => p.playerId === playerId);


          return index === -1 ? null : index + 1; // Rank starts from 1
        };


         const hasAnyWinner =
  !!board.winner1 ||
  !!board.winner2 ||
  !!board.winner3 ||
  !!board.loser;
 
  const getRankFromBoard = (pid) => {
  if (!hasAnyWinner) return null;   // ✅ Nobody gets rank yet
 
  if (board.winner1 === pid) return 1;
  if (board.winner2 === pid) return 2;
  if (board.winner3 === pid) return 3;
  if (board.loser  === pid) return 4;
 
  return null; // ✅ Other players stay unranked
};


        updatedPlayers = flmRows.map((r) => ({
          playerId: r.playerId,
          activePlayer: r.activePlayerId ? {id: r.activePlayerId, name: r.activePlayerName, role: r.activePlayerRole} : null ,
          playerName: r.playerName,
          kills: Number(r.kills ?? 0),
          currentDiceRollBalance: Number(r.currentDiceRollBalance ?? 0),
          currentMoveBalance: Number(r.currentMoveBalance ?? 0),
          moves: Number(r.moves ?? 0),
          movesLost: Number(r.movesLost ?? 0),
          color: r.color,
          hearts: Number(r.hearts ?? 0),
          spades: Number(r.spades ?? 0),
          home: Number(r.home ?? 0),
          teamName: r.teamName,
          diamonds: Number(r.diamonds ?? 0),
          winPosition: getWinPosition(r.playerId),
          // rank: getRank(r.playerId, flmRows),
          rank: getRankFromBoard(r.playerId),
          lastMovedAt: r.lastMovedAt
        }));
      }
      
      const movedPawn = updatedPawns.find((pawn) => pawn.id === pawnId);


      const delta = {
        success: true,
        data: {
          boardId,
          updatedPawns,
          updatedPlayers,
          updatedDice: [],
          movedPawn: {
            pawnId,
            playerId,
            prevPosition: movedPawn?.prevPosition || "",
            newPosition: movedPawn?.currentPosition || "",
            steps: -movesLost,
          },
        },
      };


      io.to(boardId).emit("pawnMoved", delta);
     
       
      // ✅ ALSO UPDATE HOME PAGE LIVE TAB AFTER DANGER ZONE MOVE
const [[liveBoard]] = await db.execute(
  `SELECT status, winner1, winner2, winner3, loser, actualEndTime
   FROM boards WHERE id = ?`,
  [boardId]
);
 
io.emit("boardSummaryUpdated", {
  boardId,
  updatedPlayers: delta.data.updatedPlayers,
 
  boardStatus: {
    status: liveBoard.status,
    winner1: liveBoard.winner1,
    winner2: liveBoard.winner2,
    winner3: liveBoard.winner3,
    loser:   liveBoard.loser,
    actualEndTime: liveBoard.actualEndTime
  }
});

      return safeAck({ ok: true, msg: "Danger move + capture handled", ...delta });
    } catch (txErr) {
      console.error("Danger-zone tx error:", txErr);
      try {
        await conn.rollback();
      } catch (rbErr) {
        console.error("Rollback failed:", rbErr);
      }
      return safeAck({
        ok: false,
        msg: "Danger-zone transaction failed",
        error: txErr.message,
      });
    } finally {
      if (conn) {
        try {
          conn.release();
        } catch {}
      }
    }
  } catch (err) {
    console.error("Fatal error in handleDangerZonePawnMove:", err);
    return safeAck({
      ok: false,
      msg: "Unexpected server error",
      error: err.message,
    });
  }
};
