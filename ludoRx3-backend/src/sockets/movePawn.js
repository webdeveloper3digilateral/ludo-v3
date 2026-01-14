import db from "../config/db.js";
import handleFinalPos from "../utils/handleFinalPos.js";
import handleCapture from "../utils/handleCapture.js";
import { canPlayerAct, advanceTurnAfterMove } from "./turnState.js";
import { dangerZonePawnMove } from "./dangerZonePawnMove.js";
import { checkActivePlayerForSocket } from "../utils/checkActivePlayer.js";
import { createNotification } from "../utils/createNotification.js";

export const movePawn = async (io, socket, payload, ack) => {
  const safeAck = (x) => {
    try {
      ack?.(x);
    } catch {}
  };

  let conn = null;

  try {
    const {
      boardId,
      pawnId,
      playerId,
      userId,
      diceValue = null,
    } = payload ?? {};

    // --- Input validation
    if (!boardId || !pawnId || !playerId) {
      console.error("Validation error: Missing required fields", {
        boardId,
        pawnId,
        playerId,
      });
      return safeAck({
        ok: false,
        msg: "Missing required fields: boardId, pawnId, or playerId",
      });
    }

    // userId is the actual logged-in user's id (MR or FLM); playerId is the board slot (FLM)

    const actualUserId = userId || playerId;

    const isAutoMove = payload?.isAutoMove === true;

    // ✅ Get database connection FIRST (before any database queries)
    let conn = null;
    try {
      conn = await db.getConnection();
    } catch (connErr) {
      console.error("Database connection error:", connErr);
      return safeAck({
        ok: false,
        msg: "Failed to establish database connection",
        error: connErr.message,
      });
    }

    // ✅ Declare activeCheck outside the if block
    let activeCheck = null;

    if (!isAutoMove) {
      // ACTIVE PLAYER CHECK - Only one player per team can play at a time (manual moves only)
      activeCheck = await checkActivePlayerForSocket(boardId, actualUserId);
      if (!activeCheck.canPlay) {
        conn.release(); // ✅ Release connection before returning
        return safeAck({
          ok: false,
          msg: activeCheck.message,
          isViewOnly: true,
          activePlayer: activeCheck.activePlayer,
        });
      }
    }

    // ✅ For auto-moves, determine player role manually since we skipped activeCheck
    let actorRole = null;
    let flmId = null;

    if (isAutoMove) {
      // Manual role determination for auto-moves
      const [mrCheck] = await conn.execute(
        `SELECT flmId FROM mrs WHERE mrId = ? LIMIT 1`,
        [actualUserId]
      );

      if (mrCheck.length > 0) {
        actorRole = "MR";
        flmId = mrCheck[0].flmId;
      } else {
        const [flmCheck] = await conn.execute(
          `SELECT flmId FROM flms WHERE flmId = ? LIMIT 1`,
          [actualUserId]
        );

        if (flmCheck.length > 0) {
          actorRole = "FLM";
          flmId = actualUserId;
        }
      }

      if (!actorRole) {
        conn.release(); // ✅ Release connection before returning
        return safeAck({
          ok: false,
          msg: "Player not found in system",
        });
      }
    } else {
      // Use activeCheck for manual moves
      if (!activeCheck?.playerRole) {
        conn.release(); // ✅ Release connection before returning
        return safeAck({
          ok: false,
          msg: "Player role could not be determined",
        });
      }

      actorRole = activeCheck.playerRole;
      flmId = flmId;
    }

    // ✅ Remove the "Only MR can play" check for auto-moves
    if (!isAutoMove && actorRole !== "MR") {
      conn.release(); // ✅ Release connection before returning
      return safeAck({
        ok: false,
        msg: "Only MR can play - FLM is view-only",
      });
    }

    // WINNER CHECK - Prevent winners/losers from making moves
    const teamFlmId = flmId || playerId;
    const [boardWinnerCheck] = await conn.execute(
      `SELECT winner1, winner2, winner3, loser 
       FROM boards 
       WHERE id = ?`,
      [boardId]
    );

    if (boardWinnerCheck.length > 0) {
      const board = boardWinnerCheck[0];
      const isWinner =
        board.winner1 === teamFlmId ||
        board.winner2 === teamFlmId ||
        board.winner3 === teamFlmId ||
        board.loser === teamFlmId;

      if (isWinner) {
        conn.release();
        return safeAck({
          ok: false,
          msg: "You have already finished this game and cannot make moves",
        });
      }
    }

    // For MRs, ensure we use the MR ID (not FLM ID) for balance checking
    // If the requesting player is the active player and is an MR, use their MR ID
    // ✅ Simplified for both manual and auto-moves
    const mrIdForBalance = actorRole === "MR" ? actualUserId : playerId;

    // 🔒 TURN & BALANCE CHECK (pass mrIdForBalance for MR balance checking)
    // ✅ TURN BALANCE CHECK - Skip for auto-moves
    if (!isAutoMove) {
      const can = await canPlayerAct(
        io,
        boardId,
        playerId,
        mrIdForBalance,
        actorRole
      );
      if (!can.ok) {
        conn.release(); // ✅ Release connection
        if (can.reason === "NOBALANCE") {
          return safeAck({
            ok: false,
            msg: "Insufficient dice rolls. Please upload to earn more.",
          });
        }
        if (can.reason === "NOTYOURTURN") {
          return safeAck({
            ok: false,
            msg: "Not your turn",
          });
        }
        return safeAck({
          ok: false,
          msg: "Cannot move pawn",
        });
      }
    }

    // Database connection already established above for winner check

    // track the affected players for snapshot later
    const affectedPlayerIds = new Set();
    const changedPawnIds = new Set();
    if (playerId) affectedPlayerIds.add(playerId);
    let movingPawn;
    let movedPawn;
    let hasCaptured = 0;
    let capturedPawnIds = [];
    let kills = 0;
    let finalCellId;
    let capturedPawnsData = [];

    // Use the MR ID for the actor (from requestingPlayerRecord if available, otherwise actualUserId)
    // Declare outside try block so it's accessible after transaction commit
    // ✅ Simplified actorId determination
    const actorId = actorRole === "MR" ? actualUserId : playerId;

    // teamFlmId already declared above

    try {
      // Start transaction
      await conn.beginTransaction();

      // Use actor balances; mirror to FLM
      let playerBeforeMove;
      if (actorRole === "MR") {
        const [mrRows] = await conn.execute(
          `SELECT currentDiceRollBalance, currentMoveBalance FROM mrs
           WHERE mrId = ?`,
          [actorId]
        );
        playerBeforeMove = mrRows[0] || {
          currentDiceRollBalance: 0,
          currentMoveBalance: 0,
        };
      } else {
        const [flmBeforeMoveRows] = await conn.execute(
          `SELECT currentDiceRollBalance, currentMoveBalance FROM flms
           WHERE flmId = ?`,
          [teamFlmId]
        );
        playerBeforeMove = flmBeforeMoveRows[0] || {
          currentDiceRollBalance: 0,
          currentMoveBalance: 0,
        };
      }

      // Keep flmBeforeMove for backward compatibility in logs (team snapshot)
      const [flmBeforeMoveRows] = await conn.execute(
        `SELECT currentDiceRollBalance, currentMoveBalance FROM flms
         WHERE flmId = ?`,
        [teamFlmId]
      );
      const flmBeforeMove = flmBeforeMoveRows[0] || {
        currentDiceRollBalance: 0,
        currentMoveBalance: 0,
      };

      // getAllPawnsBeforeMove
      const [allPawnsBeforeMove] = await conn.execute(
        `SELECT * FROM pawns
        WHERE boardId = ?`,
        [boardId]
      );

      movingPawn = allPawnsBeforeMove.find((pawn) => pawn.id === pawnId);
      const {
        finalPosition,
        finalType,
        isSafe,
        moves,
        startPosition,
        finalCellNum,
      } = handleFinalPos(
        movingPawn.currentPosition,
        diceValue,
        movingPawn.color,
        movingPawn.type
      );
      finalCellId = finalCellNum;

      // 1) Update moving pawn
      try {
        const [updateResult] = await conn.execute(
          `UPDATE pawns
            SET type = ?, prevPosition = ?, currentPosition = ?, isSafe = ?, moves = moves + ?, lastMovedAt = CURRENT_TIMESTAMP(3)
          WHERE id = ? AND playerId = ? AND boardId = ?`,
          [
            finalType,
            String(movingPawn.currentPosition),
            String(finalPosition),
            isSafe,
            moves,
            pawnId,
            playerId,
            boardId,
          ]
        );

        if (updateResult.affectedRows === 0) {
          throw new Error(
            `No pawn found with id=${pawnId}, playerId=${playerId}, boardId=${boardId}`
          );
        }

        if (finalType === "center") {
          const [[result]] = await conn.execute(
            `SELECT 
              NOT EXISTS (SELECT 1 FROM pawns WHERE playerId = ? AND boardId = ? AND type = 'main') as noMainPawns,
              EXISTS (SELECT 1 FROM pawns WHERE playerId = ? AND boardId = ? AND type = 'base') as hasBasePawns
            `,
            [playerId, boardId, playerId, boardId]
          );

          // If no main pawns AND has base pawns, unlock one
          if (result.noMainPawns === 1 && result.hasBasePawns === 1) {
            await conn.execute(
              `UPDATE pawns 
              SET type = 'main', prevPosition = '0', currentPosition = ?, lastMovedAt = CURRENT_TIMESTAMP(3)
              WHERE playerId = ? AND boardId = ? AND type = 'base'
              LIMIT 1`,
              [startPosition, playerId, boardId]
            );
            // Get the updated pawn to emit to clients
            const [[unlockedPawn]] = await conn.execute(
              `SELECT * FROM pawns 
              WHERE playerId = ? AND boardId = ? AND type = 'main'
              ORDER BY lastMovedAt DESC LIMIT 1`,
              [playerId, boardId]
            );
            changedPawnIds.add(unlockedPawn?.id);
          }
        }

        // Check if the pawn reached finished position
        if (finalType === "center" || finalPosition === "finished") {
          // Count how many pawns are finished for this player in this board
          const [finishedPawns] = await conn.execute(
            `SELECT COUNT(*) as finishedCount 
            FROM pawns 
            WHERE playerId = ? AND boardId = ? AND type = 'center'`,
            [playerId, boardId]
          );

          // If all 4 pawns are finished, update the boards table
          if (finishedPawns[0].finishedCount === 4) {
            // Check current board state first
            const [currentBoardState] = await conn.execute(
              `SELECT winner1, winner2, winner3, player1, player2, player3, player4 
              FROM boards WHERE id = ?`,
              [boardId]
            );

            const boardBefore = currentBoardState[0];

            // Assign winner position if not already assigned
            if (boardBefore.winner1 === null) {
              await conn.execute(`UPDATE boards SET winner1 = ? WHERE id = ?`, [
                playerId,
                boardId,
              ]);
            } else if (boardBefore.winner2 === null) {
              await conn.execute(`UPDATE boards SET winner2 = ? WHERE id = ?`, [
                playerId,
                boardId,
              ]);
            } else if (boardBefore.winner3 === null) {
              await conn.execute(`UPDATE boards SET winner3 = ? WHERE id = ?`, [
                playerId,
                boardId,
              ]);
            }

            // Get updated board state to determine position
            const [updatedBoardForPosition] = await conn.execute(
              `SELECT winner1, winner2, winner3 FROM boards WHERE id = ?`,
              [boardId]
            );
            const boardForPosition = updatedBoardForPosition[0];

            let position = 1;
            if (boardForPosition.winner1 === playerId) position = 1;
            else if (boardForPosition.winner2 === playerId) position = 2;
            else if (boardForPosition.winner3 === playerId) position = 3;

            // 🔔 Notification for winner
            await createNotification(
              boardId,
              actorId, // ✅ Use actorId (MR or FLM who made the move)
              actorRole, // ✅ Pass role
              "winner",
              `{actorName} finished at position ${position}!`, // ✅ Use placeholder
              {
                playerId: actorId,
                position,
              }
            );

            // Get updated board state after winner assignment
            const [updatedBoardState] = await conn.execute(
              `SELECT winner1, winner2, winner3, loser, player1, player2, player3, player4 
              FROM boards 
              WHERE id = ?`,
              [boardId]
            );
            const boardAfter = updatedBoardState[0];

            // Check if all 16 pawns (4 players × 4 pawns) are finished
            const [allFinishedPawns] = await conn.execute(
              `SELECT COUNT(*) as totalFinished 
              FROM pawns 
              WHERE boardId = ? AND type = 'center'`,
              [boardId]
            );

            // If all 16 pawns are finished, set actualEndTime and loser but keep status='active'
            // The cron job will set status='finished' later
            if (allFinishedPawns[0].totalFinished === 16) {
              // Find the remaining player (loser) if not already set
              if (boardAfter.loser === null) {
                const allPlayers = [
                  boardAfter.player1,
                  boardAfter.player2,
                  boardAfter.player3,
                  boardAfter.player4,
                ].filter((p) => p !== null);

                const winners = [
                  boardAfter.winner1,
                  boardAfter.winner2,
                  boardAfter.winner3,
                ].filter((w) => w !== null);

                // Find the player who is not in winners list
                const remainingPlayer = allPlayers.find(
                  (player) => !winners.includes(player)
                );

                if (remainingPlayer) {
                  await conn.execute(
                    `UPDATE boards SET loser = ?, actualEndTime = NOW() WHERE id = ?`,
                    [remainingPlayer, boardId]
                  );
                }
              } else {
                // Loser already set, just update actualEndTime if not set
                await conn.execute(
                  `UPDATE boards SET actualEndTime = NOW() WHERE id = ? AND actualEndTime IS NULL`,
                  [boardId]
                );
              }
            }
          }
          const [[homePlayerData]] = await conn.execute(
            `SELECT flmName FROM flms WHERE flmId = ?`,
            [playerId]
          );

          // 🔔 Notification for going home
          await createNotification(
            boardId,
            actorId, // ✅ Use actorId
            actorRole, // ✅ Pass role
            "home",
            `{actorName} brought all pawns home!`, // ✅ Use placeholder
            {
              playerId: actorId,
              homeCount: 4,
            }
          );
        }
      } catch (pawnUpdateErr) {
        console.error("Error updating pawn position:", pawnUpdateErr);
        throw new Error(
          `Failed to update pawn position: ${pawnUpdateErr.message}`
        );
      }

      // 2) Update move stats (actor MR) and mirror to FLM
      try {
        const [mrUpdateResult] = await conn.execute(
          `UPDATE mrs  
            SET moves = moves + ?,
                currentMoveBalance = currentMoveBalance + ?
          WHERE mrId = ?`,
          [moves, moves, actorId]
        );

        if (mrUpdateResult.affectedRows === 0) {
          throw new Error(`No MR found with mrId=${actorId}`);
        }

        const [updateflmResult] = await conn.execute(
          `UPDATE flms  
            SET moves = moves + ?,
                currentMoveBalance = currentMoveBalance + ?
          WHERE flmId = ?`,
          [moves, moves, teamFlmId]
        );

        if (updateflmResult.affectedRows === 0) {
          throw new Error(`No FLM found with flmId=${teamFlmId}`);
        }
      } catch (playerUpdateErr) {
        console.error("Error updating player moves:", playerUpdateErr);
        throw new Error(
          `Failed to update player moves: ${playerUpdateErr.message}`
        );
      }

      // 3) Update dice value to null meaning consumed (actor-specific, using INSERT ... ON DUPLICATE KEY UPDATE)
      // Also update boardStatus, currentBoardId, and teamName
      try {
        // Fetch board status
        const [boardRows] = await conn.execute(
          `SELECT status FROM boards WHERE id = ?`,
          [boardId]
        );
        const boardStatus = boardRows[0]?.status || "active";

        // Fetch team name from FLMs table (for MRs, use their flmId; for FLMs, use their own id)
        let teamName = null;
        if (actorRole === "MR") {
          const [mrRows] = await conn.execute(
            `SELECT flmId FROM mrs WHERE mrId = ?`,
            [actorId]
          );
          if (mrRows.length > 0 && mrRows[0].flmId) {
            const [flmRows] = await conn.execute(
              `SELECT teamName FROM flms WHERE flmId = ?`,
              [mrRows[0].flmId]
            );
            teamName = flmRows[0]?.teamName || null;
          }
        } else if (actorRole === "FLM") {
          const [flmRows] = await conn.execute(
            `SELECT teamName FROM flms WHERE flmId = ?`,
            [actorId]
          );
          teamName = flmRows[0]?.teamName || null;
        }

        await conn.execute(
          `INSERT INTO diceRolls (playerId, role, diceValue, rolledAt, currentBoardId, boardStatus, teamName)
           VALUES (?, ?, NULL, CURRENT_TIMESTAMP(3), ?, ?, ?)
           ON DUPLICATE KEY UPDATE 
             diceValue = NULL, 
             rolledAt = CURRENT_TIMESTAMP(3),
             currentBoardId = VALUES(currentBoardId),
             boardStatus = VALUES(boardStatus),
             teamName = VALUES(teamName)`,
          [actorId, actorRole, boardId, boardStatus, teamName]
        );
      } catch (diceUpdateErr) {
        console.error("Error updating dice value:", diceUpdateErr);
        throw new Error(
          `Failed to update dice values: ${diceUpdateErr.message}`
        );
      }

      // getAllPawnsAfterMove
      const [allPawnsAfterMove] = await conn.execute(
        `SELECT * FROM pawns
        WHERE boardId = ?`,
        [boardId]
      );

      movedPawn = allPawnsAfterMove.find((pawn) => pawn.id === pawnId);
      // const captureResult = handleCapture(movedPawn, allPawnsAfterMove);

      // 🔹 assign to outer variables
      const capturedPawnIds = [];
      const kills = 0;
      const capturedPawnsData = [];

      // 4) Update kills if captured (actor MR, mirror to FLM)
      if (hasCaptured) {
        try {
          const captureCount = capturedPawnIds?.length || 0;
          if (captureCount === 0) {
            throw new Error("hasCaptured is true but capturedPawnIds is empty");
          }

          await conn.execute(
            `UPDATE mrs 
              SET kills = kills + ?,
                  currentDiceRollBalance = currentDiceRollBalance + 1
             WHERE mrId = ?`,
            [kills, actorId]
          );

          const [flmkillUpdateResult] = await conn.execute(
            `UPDATE flms 
              SET kills = kills + ?,
                  currentDiceRollBalance = currentDiceRollBalance + 1
             WHERE flmId = ?`,
            [kills, teamFlmId]
          );

          const [pawnkillUpdateResult] = await conn.execute(
            `UPDATE pawns 
              SET kills = kills + ?
             WHERE id = ?`,
            [kills, pawnId]
          );

          if (flmkillUpdateResult.affectedRows === 0) {
            throw new Error(
              `No player found with flmId=${teamFlmId} for kill update`
            );
          } else if (pawnkillUpdateResult.affectedRows === 0) {
            throw new Error(
              `No pawn found with pawnId=${pawnId} for kill update`
            );
          }
        } catch (killUpdateErr) {
          console.error("Error updating player kills:", killUpdateErr);
          throw new Error(
            `Failed to update player kills: ${killUpdateErr.message}`
          );
        }
      }

      // 5) Prepare moveLogs rows (mover + captured)
      const logRows = [
        [
          boardId,
          actorId,
          actorRole,
          pawnId,
          diceValue,
          String(movingPawn.currentPosition ?? null),
          String(finalPosition ?? null),
          hasCaptured ? 1 : 0,
          0,
          JSON.stringify(capturedPawnIds),
          moves,
          playerBeforeMove.currentMoveBalance,
          playerBeforeMove.currentDiceRollBalance,
        ],
      ];

      // 6) Handle captured pawns move swap from captured to capturing
      if (
        hasCaptured &&
        Array.isArray(capturedPawnIds) &&
        capturedPawnIds.length
      ) {
        try {
          const placeholders = capturedPawnIds.map(() => "?").join(",");
          const [capPawnRows] = await conn.query(
            `SELECT id, playerId, currentPosition, moves, hasHeart, color
              FROM pawns
              WHERE id IN (${placeholders})`,
            capturedPawnIds
          );

          if (capPawnRows.length !== capturedPawnIds.length) {
            throw new Error(
              `Mismatch: Expected ${capturedPawnIds.length} captured pawns, found ${capPawnRows.length}`
            );
          }

          for (const row of capPawnRows) {
            const fromPos = String(row.currentPosition ?? "0");
            const movesLost = -Math.abs(row.moves);
            const capturedPlayerId = row.playerId;

            const [capturedFlmBeforeMoveRows] = await conn.execute(
              `SELECT currentDiceRollBalance, currentMoveBalance FROM flms
              WHERE flmId = ?
              `,
              [capturedPlayerId]
            );
            const capturedFlmBeforeMove = capturedFlmBeforeMoveRows[0];

            // Capture if: (1) captured pawn has no heart, OR (2) both pawns have hearts
            if (
              row.hasHeart !== 1 ||
              (row.hasHeart === 1 && movedPawn.hasHeart === 1)
            ) {
              // Send captured pawn back to base
              const [capturedPawnUpdateResult] = await conn.execute(
                `UPDATE pawns
                    SET type = 'base',
                        prevPosition = ?,
                        currentPosition = '0',
                        moves = 0,
                        movesLost = movesLost + ?,
                        isSafe = 1,
                        hasHeart = 0
                  WHERE id = ?`,
                [fromPos, row.moves, row.id]
              );

              // Update capturing pawn: gain moves and remove heart if both had hearts
              const removeCapturerHeart =
                row.hasHeart === 1 && movedPawn.hasHeart === 1 ? 1 : 0;
              const capturingPawnUpdateResult = await conn.execute(
                `UPDATE pawns SET hasHeart = GREATEST(hasHeart - ?, 0) WHERE id = ?`,
                [removeCapturerHeart, pawnId]
              );

              // Update moves lost for captured FLM (always use FLM stats)
              const [capturedFlmUpdateResult] = await conn.execute(
                `UPDATE flms
                    SET currentMoveBalance = currentMoveBalance - ?
                  WHERE flmId = ?`,
                [row.moves, capturedPlayerId]
              );

              // Update moves earned for capturing FLM (always use FLM stats)
              // const [capturingFlmUpdateResult] = await conn.execute(
              //   `UPDATE flms
              //       SET currentMoveBalance = currentMoveBalance + ?,
              //           moves = moves + ?
              //     WHERE flmId = ?`,
              //   [row.moves, row.moves, playerId]
              // );

              if (
                capturedPawnUpdateResult.affectedRows === 0 ||
                capturingPawnUpdateResult.affectedRows === 0 ||
                capturedFlmUpdateResult.affectedRows === 0
                // capturingFlmUpdateResult.affectedRows === 0
              ) {
                throw new Error(
                  `Failed to reset captured pawn and flm moves with id=${row.id}`
                );
              }

              // ✅ Log entry for pawn sent back to base
              logRows.push([
                boardId,
                capturedPlayerId,
                "FLM",
                row.id,
                null,
                fromPos,
                "0",
                0,
                1,
                null,
                movesLost,
                capturedFlmBeforeMove.currentMoveBalance,
                capturedFlmBeforeMove.currentDiceRollBalance,
              ]);

              // 🔥 Auto-unlock logic for captured player
              const [[capturedPlayerStatus]] = await conn.execute(
                `SELECT 
                  NOT EXISTS (SELECT 1 FROM pawns WHERE playerId = ? AND boardId = ? AND type = 'main') as noMainPawns,
                  EXISTS (SELECT 1 FROM pawns WHERE playerId = ? AND boardId = ? AND type = 'base') as hasBasePawns
                `,
                [capturedPlayerId, boardId, capturedPlayerId, boardId]
              );

              // If captured player has no main pawns AND has base pawns, unlock one
              if (
                capturedPlayerStatus.noMainPawns === 1 &&
                capturedPlayerStatus.hasBasePawns === 1
              ) {
                const homeAreaIdByColor = {
                  blue: 1,
                  red: 2,
                  green: 3,
                  yellow: 4,
                };
                const capturedPlayerStartPosition = `cell-area-${
                  homeAreaIdByColor[row.color]
                }-id-14`;

                const [unlockedResult] = await conn.execute(
                  `UPDATE pawns 
                  SET type = 'main', prevPosition = '0', currentPosition = ?, lastMovedAt = CURRENT_TIMESTAMP(3)
                  WHERE playerId = ? AND boardId = ? AND type = 'base'
                  LIMIT 1`,
                  [capturedPlayerStartPosition, capturedPlayerId, boardId]
                );

                if (unlockedResult.affectedRows > 0) {
                  const [[unlockedPawn]] = await conn.execute(
                    `SELECT id FROM pawns 
                    WHERE playerId = ? AND boardId = ? AND type = 'main' AND currentPosition = ?
                    ORDER BY lastMovedAt DESC LIMIT 1`,
                    [capturedPlayerId, boardId, capturedPlayerStartPosition]
                  );

                  if (unlockedPawn?.id) {
                    changedPawnIds.add(unlockedPawn.id);
                  }
                }
              }
            } else {
              // Captured pawn has heart but capturing pawn doesn't - only remove heart
              const [capturedPawnUpdateResult] = await conn.execute(
                `UPDATE pawns
                    SET hasHeart = 0
                  WHERE id = ?`,
                [row.id]
              );

              if (capturedPawnUpdateResult.affectedRows === 0) {
                throw new Error(
                  `Failed to remove heart from pawn with id=${row.id}`
                );
              }
            }

            // Track affected players for captured pawns
            affectedPlayerIds.add(capturedPlayerId);
          }
        } catch (captureErr) {
          console.error("Error handling captured pawns:", captureErr);
          throw new Error(
            `Failed to handle captured pawns: ${captureErr.message}`
          );
        }
      }

      if (
        hasCaptured &&
        Array.isArray(capturedPawnIds) &&
        capturedPawnIds.length
      ) {
        for (const capturedPawnId of capturedPawnIds) {
          const capturedPawn = allPawnsBeforeMove.find(
            (p) => p.id === capturedPawnId
          );

          if (capturedPawn && capturedPawn.currentPosition !== "0") {
            const posMatch = capturedPawn.currentPosition.match(
              /cell-area-(\d+)-id-(\d+)/
            );

            if (posMatch) {
              const currentArea = Number(posMatch[1]);
              const currentCell = Number(posMatch[2]);

              const homeAreaIdByColor = {
                blue: 1,
                red: 2,
                green: 3,
                yellow: 4,
              };

              const startAreaId = homeAreaIdByColor[capturedPawn.color];
              const startCellNum = 14;

              let stepsToBase = 0;
              let tempArea = currentArea;
              let tempCell = currentCell;

              while (
                !(tempArea === startAreaId && tempCell === startCellNum) &&
                stepsToBase < 100
              ) {
                tempCell--;
                stepsToBase++;

                if (tempCell < 1) {
                  tempCell = 18;
                  tempArea--;
                  if (tempArea < 1) {
                    tempArea = 4;
                  }
                }

                if (tempCell === 12 && tempArea !== startAreaId) {
                  tempCell = 7;
                }
              }

              capturedPawnsData.push({
                pawnId: capturedPawn.id,
                playerId: capturedPawn.playerId,
                prevPosition: capturedPawn.currentPosition,
                stepsToBase: stepsToBase,
              });

              // 🔔 Notification for kills
              if (capturedPawnsData.length > 0) {
                // Get captured player names
                const capturedPlayerNames = [];
                for (const captured of capturedPawnsData) {
                  const [[capturedPlayerData]] = await conn.execute(
                    `SELECT flmName FROM flms WHERE flmId = ?`,
                    [captured.playerId]
                  );
                  capturedPlayerNames.push(capturedPlayerData.flmName);
                }

                await createNotification(
                  boardId,
                  actorId, // ✅ Use actorId (MR or FLM who made the kill)
                  actorRole, // ✅ Pass role
                  "kill",
                  `{actorName} killed ${capturedPlayerNames.join(", ")}`, // ✅ Use placeholder
                  {
                    killerPlayerId: actorId,
                    capturedPawns: capturedPawnsData,
                    killCount: capturedPawnsData.length,
                  }
                );
              }
            }
          }
        }
      }

      // 7) Insert all move logs in bulk
      try {
        const placeholders = logRows
          .map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .join(", ");
        await conn.execute(
          `INSERT INTO moveLogs
             (boardId, playerId, role, pawnId, diceValue, fromPosition, toPosition, hasCaptured, gotCaptured, capturedPawnIds, actualMoves, prevMoveBalance, atDiceRollBalance)
           VALUES ${placeholders}`,
          logRows.flat()
        );
      } catch (logInsertErr) {
        console.error("Error inserting move logs:", logInsertErr);
        throw new Error(`Failed to insert move logs: ${logInsertErr.message}`);
      }

      // Commit transaction
      await conn.commit();
      console.log(
        `Transaction committed successfully for boardId=${boardId}, pawnId=${pawnId}`
      );

      try {
        await createNotification(
          boardId,
          actorId,
          actorRole,
          "dice_roll",
          `{actorName} moved a pawn ${moves} steps`,
          {
            playerId: playerId,
            pawnId: pawnId,
            steps: moves,
            isAutoMove: isAutoMove || false,
          }
        );
        console.log("Move notification created successfullyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy");
      } catch (notifError) {
        console.error("Failed to create move notification:", notifError);
      }
    } catch (txErr) {
      // Rollback transaction on any error
      console.error("Transaction error, rolling back:", txErr);

      try {
        await conn.rollback();
        console.log("Transaction rolled back successfully");
      } catch (rollbackErr) {
        console.error("CRITICAL: Rollback failed:", rollbackErr);
        return safeAck({
          ok: false,
          msg: "Transaction failed and rollback also failed",
          error: txErr.message,
          rollbackError: rollbackErr.message,
        });
      }

      // Provide user-friendly error messages for common issues
      let userMessage = "Transaction failed and was rolled back";
      if (txErr.code === "ER_LOCK_WAIT_TIMEOUT") {
        userMessage = "Server is busy. Please try again.";
      } else if (txErr.code === "ECONNRESET" || txErr.code === "ETIMEDOUT") {
        userMessage = "Connection issue. Please try again.";
      }

      return safeAck({
        ok: false,
        msg: userMessage,
        error: txErr.message,
      });
    } finally {
      // Always release the connection
      if (conn) {
        try {
          conn.release();
          console.log("Database connection released");
        } catch (releaseErr) {
          console.error("Error releasing connection:", releaseErr);
        }
      }
    }

    // -------- Build minimal delta snapshot ( AFTER successful commit ) --------
    let loggedInMrStats = null; // Declare outside try block so it's accessible when building delta

    try {
      // 1) Only fetch changed pawns (moved + captured + unlocked)
      changedPawnIds.add(pawnId);
      if (Array.isArray(capturedPawnIds)) {
        for (const id of capturedPawnIds) {
          if (id) changedPawnIds.add(id);
        }
      }

      let updatedPawns = [];
      if (changedPawnIds.size > 0) {
        const pawnPlaceholders = Array.from(changedPawnIds)
          .map(() => "?")
          .join(", ");
        const [pawnsRows] = await db.execute(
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

      // 2) Only fetch affected players (mover + owners of captured pawns)
      const updatedPlayers = [];
      if (affectedPlayerIds.size > 0) {
        const flmIds = Array.from(affectedPlayerIds);
        const flmPlaceholders = flmIds.map(() => "?").join(", ");

        const [playersRows] = await db.execute(
          `
          SELECT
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
            AND f.flmId IN (${flmPlaceholders})
          ORDER BY pn.color;
          `,
          [boardId, boardId, ...flmIds]
        );

        // 🔍 DEBUG: Log updated player stats after move
        console.log(
          "[movePawn] Updated player stats after move:",
          JSON.stringify(
            playersRows.map((p) => ({
              playerId: p.playerId,
              activePlayerId: p.activePlayerId,
              activePlayerRole: p.activePlayerRole,
              mrBoardMoves: p.mrBoardMoves,
              moves: p.moves,
              diceRolled: p.diceRolled,
              currentDiceRollBalance: p.currentDiceRollBalance,
            })),
            null,
            2
          )
        );

        // Fetch logged-in MR's updated stats (for bottom card display)
        if (actorRole === "MR" && actorId) {
          const [mrStats] = await db.execute(
            `SELECT 
              COALESCE(m.currentDiceRollBalance, 0) AS currentDiceRollBalance,
              COALESCE(m.currentHeartBalance, m.hearts, 0) AS currentHeartBalance,
              COALESCE((SELECT COALESCE(SUM(actualMoves), 0) FROM moveLogs WHERE playerId = ? AND boardId = ? AND role = 'MR'), 0) AS mrBoardMoves,
              m.flmId
            FROM mrs m
            WHERE m.mrId = ?`,
            [actorId, boardId, actorId]
          );

          if (mrStats.length > 0) {
            loggedInMrStats = {
              mrId: actorId,
              flmId: mrStats[0].flmId,
              currentDiceRollBalance: mrStats[0].currentDiceRollBalance,
              currentHeartBalance: mrStats[0].currentHeartBalance,
              mrBoardMoves: mrStats[0].mrBoardMoves,
            };
            console.log(
              "[movePawn] Logged-in MR stats after move:",
              loggedInMrStats
            );
          }
        }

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
          if (board.loser === pid) return 4;
          return null;
        };

        const getRank = (playerId, players) => {
          const sorted = [...players].sort((a, b) => b.moves - a.moves);
          const index = sorted.findIndex((p) => p.playerId === playerId);
          return index === -1 ? null : index + 1;
        };

        const hasAnyWinner =
          !!board.winner1 ||
          !!board.winner2 ||
          !!board.winner3 ||
          !!board.loser;

        const getRankFromBoard = (pid) => {
          if (!hasAnyWinner) return null; // ✅ Nobody gets rank yet

          if (board.winner1 === pid) return 1;
          if (board.winner2 === pid) return 2;
          if (board.winner3 === pid) return 3;
          if (board.loser === pid) return 4;

          return null; // ✅ Other players stay unranked
        };

        for (const r of playersRows) {
          updatedPlayers.push({
            playerId: r.playerId,
            activePlayer: r.activePlayerId
              ? {
                  id: r.activePlayerId,
                  name: r.activePlayerName,
                  role: r.activePlayerRole,
                }
              : null,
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
            // rank: getRank(r.playerId, playersRows),
            rank: getRankFromBoard(r.playerId),
            lastMovedAt: r.lastMovedAt,
          });
        }
      }

      // 3) Only fetch this player's dice row (we just set it to null)
      const [diceRows] = await db.execute(
        `SELECT playerId, diceValue, rolledAt 
           FROM diceRolls 
          WHERE playerId = ?`,
        [playerId]
      );

      const updatedDice = diceRows.map((r) => ({
        playerId: r.playerId,
        diceValue: r.diceValue,
        rolledAt: r.rolledAt,
      }));

      // 4) Build delta payload
      const delta = {
        success: true,
        data: {
          boardId,
          updatedPawns,
          updatedPlayers,
          updatedDice,
          movedPawn: {
            pawnId,
            playerId,
            prevPosition: movedPawn.prevPosition,
            newPosition: movedPawn.currentPosition,
            steps: diceValue,
          },
          capturedPawns: capturedPawnsData, // ✅ ADD THIS
          loggedInMrStats, // Include logged-in MR's updated stats for bottom card
        },
      };

      // Broadcast delta to the room and ACK the mover
      io.to(boardId).emit("pawnMoved", delta);

      // ✅ Get real board status from DB (AFTER COMMIT)
      const [[liveBoard]] = await db.execute(
        `SELECT status, winner1, winner2, winner3, loser, actualEndTime
   FROM boards WHERE id = ?`,
        [boardId]
      );

      console.log("LIVEEEBOARDD", liveBoard);
      io.emit("boardSummaryUpdated", {
        boardId,
        updatedPlayers: delta.data.updatedPlayers,

        // ✅ ONLY real DB values — no guessing
        boardStatus: {
          status: liveBoard.status,
          winner1: liveBoard.winner1,
          winner2: liveBoard.winner2,
          winner3: liveBoard.winner3,
          loser: liveBoard.loser,
          actualEndTime: liveBoard.actualEndTime,
        },
      });

      // if (finalCellId === 18 || finalCellId === 7 || finalCellId === 3) {
      //   await dangerZonePawnMove(
      //     io,
      //     socket,
      //     {
      //       boardId,
      //       pawnId,
      //       playerId,
      //     },
      //     ack
      //   );
      // }
      await advanceTurnAfterMove(io, boardId, playerId, diceValue);
      return safeAck({ ok: true, msg: "Move committed & broadcast", ...delta });
    } catch (snapshotErr) {
      console.error(
        "Error building delta snapshot (transaction was committed):",
        snapshotErr
      );
      return safeAck({
        ok: false,
        msg: "Move was saved but failed to build delta response",
        error: snapshotErr.message,
      });
    }
  } catch (err) {
    console.error("Unexpected fatal error in movePawn:", err);
    return safeAck({
      ok: false,
      msg: "Unexpected server error",
      error: err.message,
    });
  }
};
