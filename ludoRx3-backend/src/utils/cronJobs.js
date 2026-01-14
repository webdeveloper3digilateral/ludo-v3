

import cron from "node-cron";
import db from "../config/db.js";
import { formatISTDateTimeForSQL, formatISTDateForSQL, getISTDateTime } from "./istDateTime.js";

/**
 * Check and finish expired boards based on endTime.
 * Runs daily at 12:00 AM IST.
 *
 * Assumptions:
 * - process.env.TZ = "Asia/Kolkata" is set at process start
 * - endTime represents the first instant the board is invalid (exclusive)
 */
// export const checkExpiredBoards = async () => {
//   const connection = await db.getConnection();

//   try {
//     const now = new Date(); // IST (because TZ is set)
//     console.log(`[Cron Job-expired boards] Checking expired boards at ${now.toISOString()}`);

//     /**
//      * Since this cron runs at 00:00 IST:
//      * - endTime = 26-12-2025 23:59:59  → expired
//      * - endTime = 27-12-2025 00:00:00  → expired
//      *
//      * So a simple endTime <= NOW() is sufficient.
//      */
//     const [expiredBoards] = await connection.execute(
//       `
//       SELECT
//         id,
//         player1,
//         player2,
//         player3,
//         player4,
//         winner1,
//         winner2,
//         winner3,
//         loser
//       FROM boards
//       WHERE endTime IS NOT NULL
//         AND endTime <= NOW()
//         AND status != 'finished'
//       `
//     );

//     if (expiredBoards.length === 0) {
//       console.log("[Cron Job-expired boards] No expired boards found");
//       return;
//     }

//     console.log(`[Cron Job-expired boards] Found ${expiredBoards.length} expired board(s)`);

//     await connection.beginTransaction();

//     for (const board of expiredBoards) {
//       // Check if all 16 pawns are finished
//       const [allFinishedPawns] = await connection.execute(
//         `SELECT COUNT(*) as totalFinished 
//         FROM pawns 
//         WHERE boardId = ? AND type = 'center'`,
//         [board.id]
//       );

//       const allPawnsFinished = allFinishedPawns[0].totalFinished === 16;

//       // Check which winner positions are already filled
//       const hasWinner1 = !!board.winner1;
//       const hasWinner2 = !!board.winner2;
//       const hasWinner3 = !!board.winner3;
//       const hasLoser = !!board.loser;
//       const hasAllWinners = hasWinner1 && hasWinner2 && hasWinner3;

//       if (!hasAllWinners || !hasLoser) {
//         // Collect all players
//         const players = [
//           board.player1,
//           board.player2,
//           board.player3,
//           board.player4,
//         ].filter(Boolean);

//         // ✅ Fetch total moves per player from pawns table (same as board calculations)
//         const [playerMoves] = await connection.execute(
//           `
//           SELECT
//             playerId,
//             SUM(COALESCE(moves, 0)) AS totalMoves
//           FROM pawns
//           WHERE boardId = ?
//           GROUP BY playerId
//           `,
//           [board.id]
//         );

//         const movesMap = new Map();
//         for (const row of playerMoves) {
//           movesMap.set(row.playerId, Number(row.totalMoves) || 0);
//         }

//         // Ensure all players exist in map (with 0 moves if no pawns exist)
//         for (const playerId of players) {
//           if (!movesMap.has(playerId)) {
//             movesMap.set(playerId, 0);
//           }
//         }

//         // Sort players by moves (desc) - highest moves first
//         const sortedPlayers = players
//           .map(playerId => ({
//             playerId,
//             moves: movesMap.get(playerId),
//           }))
//           .sort((a, b) => b.moves - a.moves);

//         // ✅ Assign winners based on moves (highest moves = winner1, second highest = winner2, third = winner3, lowest = loser)
//         // Preserve existing winners and only fill missing positions
//         const alreadyAssigned = new Set([
//           board.winner1,
//           board.winner2,
//           board.winner3,
//           board.loser
//         ].filter(Boolean));

//         // Get players not already assigned to any position, sorted by moves
//         const availablePlayers = sortedPlayers.filter(
//           p => !alreadyAssigned.has(p.playerId)
//         );

//         // Assign missing positions based on sorted moves
//         const winner1 = hasWinner1 ? board.winner1 : (availablePlayers[0]?.playerId ?? sortedPlayers[0]?.playerId ?? null);
//         const winner2 = hasWinner2 ? board.winner2 : (availablePlayers.find(p => p.playerId !== winner1)?.playerId ?? 
//                                                       sortedPlayers.find(p => p.playerId !== winner1)?.playerId ?? null);
//         const winner3 = hasWinner3 ? board.winner3 : (availablePlayers.find(p => p.playerId !== winner1 && p.playerId !== winner2)?.playerId ?? 
//                                                       sortedPlayers.find(p => p.playerId !== winner1 && p.playerId !== winner2)?.playerId ?? null);
        
//         // Determine loser - player not in winners list
//         let loser = board.loser;
//         if (!loser) {
//           const winners = [winner1, winner2, winner3].filter(Boolean);
//           const remainingPlayer = availablePlayers.find(p => !winners.includes(p.playerId))?.playerId ??
//                                   players.find(p => !winners.includes(p.playerId)) ??
//                                   sortedPlayers[sortedPlayers.length - 1]?.playerId ?? null;
//           loser = remainingPlayer;
//         }

//         // Build update query dynamically - only update fields that need to be set
//         const updateFields = [];
//         const updateValues = [];

//         if (!hasWinner1 && winner1) {
//           updateFields.push("winner1 = ?");
//           updateValues.push(winner1);
//         }
//         if (!hasWinner2 && winner2) {
//           updateFields.push("winner2 = ?");
//           updateValues.push(winner2);
//         }
//         if (!hasWinner3 && winner3) {
//           updateFields.push("winner3 = ?");
//           updateValues.push(winner3);
//         }
//         if (!hasLoser && loser) {
//           updateFields.push("loser = ?");
//           updateValues.push(loser);
//         }

//         // Always set status and actualEndTime
//         updateFields.push("status = 'finished'");
//         updateFields.push("actualEndTime = ?");
//         updateValues.push(new Date());
//         updateValues.push(board.id);

//         if (updateFields.length > 2) { // More than just status and actualEndTime
//           await connection.execute(
//             `
//             UPDATE boards
//             SET ${updateFields.join(", ")}
//             WHERE id = ?
//             `,
//             updateValues
//           );

//           console.log(
//             `[Cron Job-expired boards] Board ${board.id} finished | W1=${winner1}, W2=${winner2}, W3=${winner3}, L=${loser}`
//           );
//         } else {
//           // Only status and actualEndTime to update
//           await connection.execute(
//             `
//             UPDATE boards
//             SET status = 'finished', actualEndTime = ?
//             WHERE id = ?
//             `,
//             [new Date(), board.id]
//           );

//           console.log(
//             `[Cron Job-expired boards] Board ${board.id} marked finished (winners already set)`
//           );
//         }
//       } else {
//         // All winners and loser already exist, just finalize status
//         await connection.execute(
//           `
//           UPDATE boards
//           SET
//             status = 'finished',
//             actualEndTime = ?
//           WHERE id = ?
//           `,
//           [new Date(), board.id]
//         );

//         console.log(
//           `[Cron Job-expired boards] Board ${board.id} marked finished (all positions already set)`
//         );
//       }
//     }

//     await connection.commit();
//     console.log(
//       `[Cron Job-expired boards] Successfully processed ${expiredBoards.length} board(s)`
//     );
//   } catch (error) {
//     if (connection) await connection.rollback();
//     console.error("[Cron Job-expired boards] Error checking expired boards:", error);
//   } finally {
//     if (connection) connection.release();
//   }
// };

export const checkExpiredBoards = async () => {
  const connection = await db.getConnection();

  try {
    const now = new Date(); // IST (because TZ is set)
    console.log(`[Cron Job-expired boards] Checking expired boards at ${now.toISOString()}`);

    // ✅ Activate boards whose startDate is today
    // First, fetch which boards will be activated
    const [boardsToActivate] = await connection.execute(
      `
      SELECT id, startTime, endTime, status
      FROM boards
      WHERE DATE(startTime) = CURDATE()
        AND status != 'active'
        AND status != 'finished'
      `
    );

    if (boardsToActivate.length > 0) {
      console.log(`[Cron Job-expired boards] 📅 Found ${boardsToActivate.length} board(s) to activate today:`);
      boardsToActivate.forEach(board => {
        console.log(`  ✅ Board #${board.id} | Start: ${board.startTime} | End: ${board.endTime} | Current Status: ${board.status}`);
      });
    } else {
      console.log(`[Cron Job-expired boards] 📅 No boards to activate today`);
    }

    // Now activate them
    const [activatedResult] = await connection.execute(
      `
      UPDATE boards
      SET status = 'active'
      WHERE DATE(startTime) = CURDATE()
        AND status != 'active'
        AND status != 'finished'
      `
    );

    if (activatedResult.affectedRows > 0) {
      console.log(`[Cron Job-expired boards] ✅ Successfully activated ${activatedResult.affectedRows} board(s)`);
    }

    /**
     * Since this cron runs at 00:00 IST:
     * - endTime = 26-12-2025 23:59:59  → expired
     * - endTime = 27-12-2025 00:00:00  → expired
     *
     * So a simple endTime <= NOW() is sufficient.
     */
    const [expiredBoards] = await connection.execute(
      `
      SELECT
        id,
        player1,
        player2,
        player3,
        player4,
        winner1,
        winner2,
        winner3,
        loser
      FROM boards
      WHERE endTime IS NOT NULL
        AND endTime <= NOW()
        AND status != 'finished'
      `
    );

    if (expiredBoards.length === 0) {
      console.log("[Cron Job-expired boards] ⏰ No expired boards found");
      return;
    }

    console.log(`[Cron Job-expired boards] ⏰ Found ${expiredBoards.length} expired board(s):`);
    expiredBoards.forEach(board => {
      console.log(`  📋 Board #${board.id} | Players: ${[board.player1, board.player2, board.player3, board.player4].filter(Boolean).join(', ')}`);
    });

    await connection.beginTransaction();

    for (const board of expiredBoards) {
      console.log(`\n[Cron Job-expired boards] 🔄 Processing Board #${board.id}...`);
      
      // Check if all 16 pawns are finished
      const [allFinishedPawns] = await connection.execute(
        `SELECT COUNT(*) as totalFinished
        FROM pawns
        WHERE boardId = ? AND type = 'center'`,
        [board.id]
      );

      const allPawnsFinished = allFinishedPawns[0].totalFinished === 16;
      console.log(`  📊 Finished pawns: ${allFinishedPawns[0].totalFinished}/16`);

      // Check which winner positions are already filled
      const hasWinner1 = !!board.winner1;
      const hasWinner2 = !!board.winner2;
      const hasWinner3 = !!board.winner3;
      const hasLoser = !!board.loser;
      const hasAllWinners = hasWinner1 && hasWinner2 && hasWinner3;
      
      console.log(`  🏆 Current winners: W1=${board.winner1 || 'NULL'}, W2=${board.winner2 || 'NULL'}, W3=${board.winner3 || 'NULL'}, L=${board.loser || 'NULL'}`);

      if (!hasAllWinners || !hasLoser) {
        // Collect all players
        const players = [
          board.player1,
          board.player2,
          board.player3,
          board.player4,
        ].filter(Boolean);

        // ✅ Fetch total moves per player from pawns table (same as board calculations)
        const [playerMoves] = await connection.execute(
          `
          SELECT
            playerId,
            SUM(COALESCE(moves, 0)) AS totalMoves
          FROM pawns
          WHERE boardId = ?
          GROUP BY playerId
          `,
          [board.id]
        );

        // ✅ Fetch last move timestamp for each player (for tie-breaking)
        // When teams have same moves, the team that reached that move count first (earlier last move) gets priority
        // moveLogs.playerId is MR ID, so join with mrs to get FLM ID (team)
        const [earliestMoves] = await connection.execute(
          `
          SELECT
            COALESCE(m.flmId, ml.playerId) AS flmId,
            MAX(ml.moveTime) AS earliestMoveTime
          FROM moveLogs ml
          LEFT JOIN mrs m ON ml.playerId = m.mrId AND ml.role = 'MR'
          WHERE ml.boardId = ?
          GROUP BY COALESCE(m.flmId, ml.playerId)
          `,
          [board.id]
        );

        const movesMap = new Map();
        for (const row of playerMoves) {
          movesMap.set(row.playerId, Number(row.totalMoves) || 0);
        }

        const earliestMoveMap = new Map();
        for (const row of earliestMoves) {
          // row.flmId is the FLM ID (team) from the query
          earliestMoveMap.set(row.flmId, new Date(row.earliestMoveTime));
        }

        // Ensure all players exist in map (with 0 moves if no pawns exist)
        for (const playerId of players) {
          if (!movesMap.has(playerId)) {
            movesMap.set(playerId, 0);
          }
        }

        // Log player moves
        console.log(`  🎲 Player moves:`);
        players.forEach(playerId => {
          const moves = movesMap.get(playerId) || 0;
          const lastMove = earliestMoveMap.get(playerId);
          console.log(`    - Player ${playerId}: ${moves} moves${lastMove ? ` (last move: ${lastMove.toISOString()})` : ' (no moves earned)'}`);
        });

        // Sort players by moves (desc) - highest moves first
        // If moves are equal, sort by last move time (asc) - team that reached that move count first gets priority
        const sortedPlayers = players
          .map(playerId => ({
            playerId,
            moves: movesMap.get(playerId),
            lastMoveTime: earliestMoveMap.get(playerId) || new Date('9999-12-31'), // Players with no moves go to end
          }))
          .sort((a, b) => {
            // First sort by moves (descending)
            if (b.moves !== a.moves) {
              return b.moves - a.moves;
            }
            // If moves are equal, sort by last move time (ascending - earlier last move = reached that count first = better)
            return a.lastMoveTime.getTime() - b.lastMoveTime.getTime();
          });

        // ✅ Filter out players with 0 moves - they should not be assigned as winners
        // Only players with moves > 0 can be winners
        const playersWithMoves = sortedPlayers.filter(p => p.moves > 0);
        
        console.log(`  ✅ Players with moves > 0: ${playersWithMoves.length}/${players.length}`);

        // ✅ Check if existing winners have moves > 0
        // If an existing winner has 0 moves, we need to clear their position
        let needsWinner1Clear = false;
        let needsWinner2Clear = false;
        let needsWinner3Clear = false;

        if (hasWinner1) {
          const winner1Moves = movesMap.get(board.winner1) || 0;
          if (winner1Moves === 0) {
            needsWinner1Clear = true;
          }
        }

        if (hasWinner2) {
          const winner2Moves = movesMap.get(board.winner2) || 0;
          if (winner2Moves === 0) {
            needsWinner2Clear = true;
          }
        }

        if (hasWinner3) {
          const winner3Moves = movesMap.get(board.winner3) || 0;
          if (winner3Moves === 0) {
            needsWinner3Clear = true;
          }
        }

        // ✅ Assign winners based on moves (highest moves = winner1, second highest = winner2, third = winner3)
        // ONLY players with moves > 0 can be winners
        // If nobody has moves > 0, keep all winner fields empty (NULL)
        
        // Initialize winners as null
        let winner1 = null;
        let winner2 = null;
        let winner3 = null;

        // Only assign winners if there are players with moves > 0
        if (playersWithMoves.length > 0) {
          // Keep existing winners if they have moves > 0, otherwise assign new ones
          // Start with winner1
          if (hasWinner1 && !needsWinner1Clear) {
            const winner1Moves = movesMap.get(board.winner1) || 0;
            if (winner1Moves > 0) {
              winner1 = board.winner1;
            }
          }
          
          if (!winner1 && playersWithMoves.length > 0) {
            winner1 = playersWithMoves[0].playerId;
          }

          // Now handle winner2 - make sure it's not the same as winner1
          if (hasWinner2 && !needsWinner2Clear) {
            const winner2Moves = movesMap.get(board.winner2) || 0;
            // Keep existing winner2 only if they have moves > 0 AND they're not winner1
            if (winner2Moves > 0 && board.winner2 !== winner1) {
              winner2 = board.winner2;
            }
          }
          
          if (!winner2 && playersWithMoves.length > 1) {
            // Find next available player (not winner1)
            const nextPlayer = playersWithMoves.find(p => p.playerId !== winner1);
            if (nextPlayer) {
              winner2 = nextPlayer.playerId;
            }
          }

          // Now handle winner3 - make sure it's not the same as winner1 or winner2
          if (hasWinner3 && !needsWinner3Clear) {
            const winner3Moves = movesMap.get(board.winner3) || 0;
            // Keep existing winner3 only if they have moves > 0 AND they're not winner1 or winner2
            if (winner3Moves > 0 && board.winner3 !== winner1 && board.winner3 !== winner2) {
              winner3 = board.winner3;
            }
          }
          
          if (!winner3 && playersWithMoves.length > 2) {
            // Find next available player (not winner1 or winner2)
            const nextPlayer = playersWithMoves.find(
              p => p.playerId !== winner1 && p.playerId !== winner2
            );
            if (nextPlayer) {
              winner3 = nextPlayer.playerId;
            }
          }
        }
        // If playersWithMoves.length === 0, all winners remain null (empty)
        
        console.log(`  🏁 Assigned winners: W1=${winner1 || 'NULL'}, W2=${winner2 || 'NULL'}, W3=${winner3 || 'NULL'}`);

        // Determine loser - ONLY assign if ALL 4 players have moves > 0
        // If fewer than 4 players have moves > 0, loser should be NULL
        let loser = board.loser;
        
        // Only assign loser if all 4 players have moves > 0
        if (playersWithMoves.length === 4) {
          // All 4 players played, assign the 4th player (lowest moves) as loser
          if (!loser) {
            const winners = [winner1, winner2, winner3].filter(Boolean);
            // Find the player with lowest moves who is not a winner
            const remainingPlayers = playersWithMoves.filter(p => !winners.includes(p.playerId));
            loser = remainingPlayers.length > 0
              ? remainingPlayers[remainingPlayers.length - 1].playerId  // Last one has lowest moves
              : null;
          }
        } else {
          // Fewer than 4 players have moves > 0, so no loser should be assigned
          // If there's an existing loser, we need to clear it
          if (hasLoser) {
            loser = null; // This will trigger clearing the loser field
          }
        }
        
        console.log(`  💀 Assigned loser: ${loser || 'NULL'} (${playersWithMoves.length === 4 ? 'All 4 players have moves' : 'Fewer than 4 players have moves'})`);

        // Build update query dynamically - only update fields that need to be set
        const updateFields = [];
        const updateValues = [];

        // Handle winner1: Clear if existing winner has 0 moves, assign if changed, or leave as is
        if (needsWinner1Clear) {
          // Clear existing winner because they have 0 moves
          updateFields.push("winner1 = NULL");
        } else if (!hasWinner1 && winner1) {
          // Assign new winner (only if moves > 0)
          updateFields.push("winner1 = ?");
          updateValues.push(winner1);
        } else if (hasWinner1 && winner1 !== board.winner1) {
          // Replace existing winner with new one (if winner1 is null, it means no player has moves > 0)
          if (winner1) {
            updateFields.push("winner1 = ?");
            updateValues.push(winner1);
          } else {
            updateFields.push("winner1 = NULL");
          }
        }
        // If hasWinner1 && !needsWinner1Clear && winner1 === board.winner1, no update needed

        // Handle winner2: Clear if existing winner has 0 moves, assign if changed, or leave as is
        if (needsWinner2Clear) {
          // Clear existing winner because they have 0 moves
          updateFields.push("winner2 = NULL");
        } else if (!hasWinner2 && winner2) {
          // Assign new winner (only if moves > 0)
          updateFields.push("winner2 = ?");
          updateValues.push(winner2);
        } else if (hasWinner2 && winner2 !== board.winner2) {
          // Replace existing winner with new one (if winner2 is null, it means no player has moves > 0)
          if (winner2) {
            updateFields.push("winner2 = ?");
            updateValues.push(winner2);
          } else {
            updateFields.push("winner2 = NULL");
          }
        }
        // If hasWinner2 && !needsWinner2Clear && winner2 === board.winner2, no update needed

        // Handle winner3: Clear if existing winner has 0 moves, assign if changed, or leave as is
        if (needsWinner3Clear) {
          // Clear existing winner because they have 0 moves
          updateFields.push("winner3 = NULL");
        } else if (!hasWinner3 && winner3) {
          // Assign new winner (only if moves > 0)
          updateFields.push("winner3 = ?");
          updateValues.push(winner3);
        } else if (hasWinner3 && winner3 !== board.winner3) {
          // Replace existing winner with new one (if winner3 is null, it means no player has moves > 0)
          if (winner3) {
            updateFields.push("winner3 = ?");
            updateValues.push(winner3);
          } else {
            updateFields.push("winner3 = NULL");
          }
        }
        // If hasWinner3 && !needsWinner3Clear && winner3 === board.winner3, no update needed

        // Handle loser: Clear if fewer than 4 players have moves, assign if all 4 played
        if (hasLoser && playersWithMoves.length < 4) {
          // Clear existing loser because fewer than 4 players have moves
          updateFields.push("loser = NULL");
        } else if (!hasLoser && loser) {
          // Assign loser (only if all 4 players have moves > 0)
          updateFields.push("loser = ?");
          updateValues.push(loser);
        } else if (hasLoser && loser !== board.loser) {
          // Replace existing loser with new one
          if (loser) {
            updateFields.push("loser = ?");
            updateValues.push(loser);
          } else {
            updateFields.push("loser = NULL");
          }
        }
        // If hasLoser && loser === board.loser, no update needed

        // Always set status and actualEndTime
        updateFields.push("status = 'finished'");
        updateFields.push("actualEndTime = ?");
        updateValues.push(new Date());
        updateValues.push(board.id);

        if (updateFields.length > 2) { // More than just status and actualEndTime
          await connection.execute(
            `
            UPDATE boards
            SET ${updateFields.join(", ")}
            WHERE id = ?
            `,
            updateValues
          );

          console.log(
            `[Cron Job-expired boards] ✅ Board #${board.id} FINISHED | W1=${winner1 || 'NULL'}, W2=${winner2 || 'NULL'}, W3=${winner3 || 'NULL'}, L=${loser || 'NULL'}`
          );
        } else {
          // Only status and actualEndTime to update
          await connection.execute(
            `
            UPDATE boards
            SET status = 'finished', actualEndTime = ?
            WHERE id = ?
            `,
            [new Date(), board.id]
          );

          console.log(
            `[Cron Job-expired boards] ✅ Board #${board.id} marked finished (winners already set correctly)`
          );
        }
      } else {
        // All winners and loser already exist, just finalize status
        await connection.execute(
          `
          UPDATE boards
          SET
            status = 'finished',
            actualEndTime = ?
          WHERE id = ?
          `,
          [new Date(), board.id]
        );

        console.log(
          `[Cron Job-expired boards] ✅ Board #${board.id} marked finished (all positions already set correctly)`
        );
      }
    }

    await connection.commit();
    console.log(`\n[Cron Job-expired boards] ✅ Successfully processed ${expiredBoards.length} expired board(s)\n`);
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("[Cron Job-expired boards] Error checking expired boards:", error);
  } finally {
    if (connection) connection.release();
  }}


/**
 * Starts the expired boards cron.
 * Runs daily at 12:00 AM IST.
 */
export const startExpiredBoardsCron = () => {
  console.log("[Cron Job-expired boards] Starting expired boards cron");
  console.log("[Cron Job-expired boards] Schedule: Daily at 12:00 AM IST");

  cron.schedule(
    // "0 0 * * *", // Midnight IST
    "58 12 * * *",

    async () => {
       console.log(`[Cron Job] Scheduled run triggered at ${new Date().toISOString()}`);
      await checkExpiredBoards();
    },
    {
      timezone: "Asia/Kolkata", // explicit & self-documenting
    }
  );

  // Safety run on startup (covers downtime cases)
  checkExpiredBoards();
};


////////////////////////////////////////////////////////////////
// /**
//  * Check and finish expired boards based on endTime
//  * Runs daily at 12:00 AM IST
//  */
// export const checkExpiredBoards = async () => {
//   const connection = await db.getConnection();
//   try {
//     console.log(`[Cron Job] Checking expired boards at ${formatISTDateTimeForSQL()}`);

//     // Get current IST date (start of day)
//     // getISTDateTime() returns a Date object where UTC methods represent IST time
//     const now = getISTDateTime();
//     const todayStart = new Date(now);
//     todayStart.setUTCHours(0, 0, 0, 0);
//     const todayStartIST = formatISTDateTimeForSQL(todayStart);
    
//     // Also get just the date part for comparison
//     const todayDateIST = formatISTDateForSQL(todayStart);

//     // Find boards where endTime has passed and status is not 'finished'
//     // Logic: 
//     // - If endTime is "2025-12-24 23:59:59", the board should expire on 2025-12-25 (not be active on 25th)
//     // - If endTime is "2025-12-25 00:00:00", the board should expire on 2025-12-25 (not be active on 25th)
//     // We check: DATE(endTime) < CURDATE() OR endTime <= NOW()
//     // This ensures:
//     //   - "2025-12-24 23:59:59" expires when current date is 2025-12-25 or later (DATE comparison)
//     //   - "2025-12-25 00:00:00" expires when current time >= 00:00:00 on 2025-12-25 (datetime comparison)
//     // endTime is stored in IST, and we compare with current IST datetime
//     const currentIST = formatISTDateTimeForSQL();
//     const [expiredBoards] = await connection.execute(
//       `SELECT id, player1, player2, player3, player4, winner1, winner2, winner3, loser, endTime
//        FROM boards
//        WHERE endTime IS NOT NULL
//          AND (DATE(endTime) < CURDATE() OR endTime <= ?)
//          AND status != 'finished'`,
//       [currentIST]  // Use current IST datetime
//     );

//     if (expiredBoards.length === 0) {
//       console.log(`[Cron Job] No expired boards found`);
//       return;
//     }

//     console.log(`[Cron Job] Found ${expiredBoards.length} expired board(s)`);

//     await connection.beginTransaction();

//     for (const board of expiredBoards) {
//       // Check if board already has all winners set
//       const hasAllWinners = board.winner1 && board.winner2 && board.winner3;

//       if (!hasAllWinners) {
//         // Get all players for this board
//         const players = [
//           board.player1,
//           board.player2,
//           board.player3,
//           board.player4,
//         ].filter(Boolean);

//         // Calculate total moves earned for each player on this board from moveLogs
//         const [playerMoves] = await connection.execute(
//           `SELECT 
//             ml.playerId,
//             SUM(CASE WHEN ml.actualMoves > 0 THEN ml.actualMoves ELSE 0 END) AS totalMoves
//            FROM moveLogs ml
//            WHERE ml.boardId = ?
//              AND ml.actualMoves IS NOT NULL
//            GROUP BY ml.playerId
//            ORDER BY totalMoves DESC`,
//           [board.id]
//         );

//         // Create a map of playerId to moves
//         const movesMap = new Map();
//         for (const pm of playerMoves) {
//           movesMap.set(pm.playerId, Number(pm.totalMoves) || 0);
//         }

//         // Ensure all players are in the map (with 0 moves if no moves logged)
//         for (const playerId of players) {
//           if (!movesMap.has(playerId)) {
//             movesMap.set(playerId, 0);
//           }
//         }

//         // Sort players by moves (descending)
//         const sortedPlayers = players
//           .map(playerId => ({
//             playerId,
//             moves: movesMap.get(playerId) || 0,
//           }))
//           .sort((a, b) => b.moves - a.moves);

//         // Determine winners and loser
//         let winner1 = null;
//         let winner2 = null;
//         let winner3 = null;
//         let loser = null;

//         if (sortedPlayers.length >= 1) {
//           winner1 = sortedPlayers[0].playerId;
//         }
//         if (sortedPlayers.length >= 2) {
//           winner2 = sortedPlayers[1].playerId;
//         }
//         if (sortedPlayers.length >= 3) {
//           winner3 = sortedPlayers[2].playerId;
//         }
//         if (sortedPlayers.length >= 4) {
//           loser = sortedPlayers[3].playerId;
//         } else if (sortedPlayers.length === 3) {
//           // For 3 players, the one with least moves is loser
//           loser = sortedPlayers[2].playerId;
//         } else if (sortedPlayers.length === 2) {
//           // For 2 players, the one with least moves is loser
//           loser = sortedPlayers[1].playerId;
//         }

//         // Update board with winners, loser, status, and actualEndTime
//         const actualEndTimeIST = formatISTDateTimeForSQL();
//         await connection.execute(
//           `UPDATE boards 
//            SET winner1 = ?,
//                winner2 = ?,
//                winner3 = ?,
//                loser = ?,
//                status = 'finished',
//                actualEndTime = ?
//            WHERE id = ?`,
//           [winner1, winner2, winner3, loser, actualEndTimeIST, board.id]
//         );

//         console.log(
//           `[Cron Job] Board ${board.id} finished: Winner1=${winner1}, Winner2=${winner2}, Winner3=${winner3}, Loser=${loser}, actualEndTime=${actualEndTimeIST}`
//         );
//       } else {
//         // Board already has winners, just mark as finished
//         const actualEndTimeIST = formatISTDateTimeForSQL();
//         await connection.execute(
//           `UPDATE boards 
//            SET status = 'finished',
//                actualEndTime = ?
//            WHERE id = ?`,
//           [actualEndTimeIST, board.id]
//         );

//         console.log(`[Cron Job] Board ${board.id} marked as finished (winners already set), actualEndTime=${actualEndTimeIST}`);
//       }
//     }

//     await connection.commit();
//     console.log(`[Cron Job] Successfully processed ${expiredBoards.length} expired board(s)`);
//   } catch (error) {
//     if (connection) await connection.rollback();
//     console.error("[Cron Job] Error checking expired boards:", error);
//   } finally {
//     if (connection) connection.release();
//   }
// };


// export const startExpiredBoardsCron = () => {
//   // Detect server timezone offset
//   const serverOffset = -new Date().getTimezoneOffset() / 60; // Offset in hours
//   const istOffset = 5.5; // IST is UTC+5:30
  
//   let cronExpression;
//   let scheduleDescription;
  
//   if (serverOffset === istOffset) {
//     // Server is in IST
//     cronExpression = "0 0 * * *"; // Every day at midnight IST
//     scheduleDescription = "Daily at 12:00 AM IST (server is in IST)";
//   } else {
//     // Server is in UTC or other timezone
//     if (serverOffset === 0) {
//       // Server is in UTC
//       cronExpression = "30 18 * * *"; // Every day at 18:30 UTC = 00:00 IST next day
//       scheduleDescription = "Daily at 12:00 AM IST (18:30 UTC, server is in UTC)";
//     } else {
//       // Server is in another timezone - calculate the equivalent time
//       // 12:00 AM IST = 18:30 UTC
//       // We need to convert 18:30 UTC to server's local time
//       const utcHour = 18;
//       const utcMinute = 30;
//       const serverHour = (utcHour - serverOffset + 24) % 24;
//       const serverMinute = utcMinute;
      
//       cronExpression = `${serverMinute} ${serverHour} * * *`;
//       scheduleDescription = `Daily at 12:00 AM IST (calculated for server timezone UTC${serverOffset >= 0 ? '+' : ''}${serverOffset})`;
      
//       console.warn(`[Cron Job] Server timezone is UTC${serverOffset >= 0 ? '+' : ''}${serverOffset}, not IST or UTC.`);
//       console.warn(`[Cron Job] Cron expression adjusted to: ${cronExpression}`);
//     }
//   }
  
//   console.log("[Cron Job] Starting expired boards checker");
//   console.log(`[Cron Job] Schedule: ${scheduleDescription}`);
//   console.log(`[Cron Job] Cron expression: ${cronExpression}`);
//   console.log(`[Cron Job] Server timezone offset: UTC${serverOffset >= 0 ? '+' : ''}${serverOffset}`);

//   cron.schedule(cronExpression, async () => {
//     console.log(`[Cron Job] Scheduled run triggered at ${formatISTDateTimeForSQL()}`);
//     await checkExpiredBoards();
//   });

//   // Run immediately on startup to check for any expired boards
//   checkExpiredBoards();
// };



///////////////////////////////////////////////////
// /**
//  * Clean up expired active player records
//  * Sets isCurrentlyActive to NULL for records where endTime has passed
//  * This should be called periodically to ensure data consistency
//  */
// export const cleanupExpiredActivePlayers = async () => {
//   const connection = await db.getConnection();
//   try {
//     const currentTimeIST = formatISTDateTimeForSQL();
    
//     // Update all records where endTime has passed and isCurrentlyActive is still 1
//     const [result] = await connection.execute(
//       `UPDATE activePlayers 
//        SET isCurrentlyActive = NULL, updatedAt = NOW()
//        WHERE isCurrentlyActive = 1
//          AND endTime IS NOT NULL
//          AND endTime <= ?`,
//       [currentTimeIST]
//     );

//     const affectedRows = result.affectedRows || 0;
    
//     if (affectedRows > 0) {
//       console.log(`[Cleanup] Updated ${affectedRows} expired active player record(s) at ${currentTimeIST}`);
//     }
    
//     return { success: true, updatedCount: affectedRows };
//   } catch (error) {
//     console.error("[Cleanup] Error cleaning up expired active players:", error);
//     return { success: false, error: error.message };
//   } finally {
//     if (connection) connection.release();
//   }
// };

// /**
//  * Start the cron job to cleanup expired active players
//  * Runs every hour to ensure expired records are updated promptly
//  */
// export const startExpiredActivePlayersCron = () => {
//   console.log("[Cron Job] Starting expired active players cleanup");
//   console.log("[Cron Job] Schedule: Every hour");
//   console.log("[Cron Job] Cron expression: 0 * * * *");

//   // Run every hour
//   cron.schedule("0 * * * *", async () => {
//     console.log(`[Cron Job] Cleaning up expired active players at ${formatISTDateTimeForSQL()}`);
//     await cleanupExpiredActivePlayers();
//   });

//   // Also run immediately on startup to clean up any stale records
//   cleanupExpiredActivePlayers();
// };

