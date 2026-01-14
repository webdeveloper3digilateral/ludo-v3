import db from "../config/db.js";
import { movePawn } from "./movePawn.js";

/**
 * Automatically selects and moves the best pawn for the given dice value
 * Rules:
 * 1. Only ONE pawn can be out of base at a time
 * 2. If pawn reaches home with leftover dice, unlock next pawn and move it
 * 3. No capturing logic
 */
export const autoMovePawn = async (io, socket, payload, ack) => {
  const safeAck = (x) => {
    try {
      ack?.(x);
    } catch {}
  };

  let connection = null;

  try {
    const { boardId, playerId, userId, diceValue, uploadId } = payload ?? {};

    if (!boardId || !playerId || !diceValue) {
      return safeAck({
        ok: false,
        msg: "Missing required fields: boardId, playerId, or diceValue",
      });
    }

    const actualUserId = userId || playerId;
    connection = await db.getConnection();

    // Get all pawns for this player
    const [pawns] = await connection.execute(
      `SELECT * FROM pawns 
       WHERE boardId = ? AND playerId = ?
       ORDER BY type, id`,
      [boardId, playerId]
    );

    if (pawns.length === 0) {
      return safeAck({
        ok: false,
        msg: "No pawns found for this player",
      });
    }

 // Helper to calculate distance to home (cell 13 = finished)
const calculateDistanceToHome = (currentPosition, color) => {
  if (!currentPosition || currentPosition === "0" || currentPosition === "finished") {
    return 999; 
  }

  const match = currentPosition.match(/cell-area-(\d+)-id-(\d+)/);
  if (!match) return 999;

  const area = Number(match[1]);
  const cellId = Number(match[2]);

  const homeAreaByColor = { blue: 1, red: 2, green: 3, yellow: 4 };
  const homeArea = homeAreaByColor[color];

  // ✅ If already in home lane (cellId >= 7), calculate direct distance to finish (cell 13)
  if (currentArea === homeArea && cellId >= 7) {
    if (cellId >= 13) {
      return 0; // Already finished
    }
    return 13 - cellId; // Distance to cell 13 (finish)
  }

  // Calculate distance around the board to home lane entrance (cell 7)
  let distance = 0;
  let currentArea = area;
  let currentCell = cellId;

  // Navigate to home lane entrance (area=homeArea, cell=7)
  while (!(currentArea === homeArea && currentCell === 7)) {
    if (distance > 100) return 999; // Safety

    currentCell++;
    distance++;

    if (currentCell > 18) {
      currentCell = 1;
      currentArea = (currentArea % 4) + 1;
    }
  }

  // ✅ Add home lane distance (from cell 7 to cell 13 = 6 more cells to finish)
  distance += 6;

  return distance;
};


    // Find pawns on board (type = 'main' or 'home')
    const pawnsOnBoard = pawns.filter(p => 
      (p.type === 'main' || p.type === 'home') && 
      p.currentPosition !== '0' && 
      p.currentPosition !== 'finished'
    );

    const pawnsInBase = pawns.filter(p => p.type === 'base' || p.currentPosition === '0');
    const pawnsFinished = pawns.filter(p => p.type === 'center' || p.currentPosition === 'finished');

    let pawnToMove = null;
    let movesToMake = diceValue;
    let needsUnlock = false;

    console.log('🤖 Auto-move analysis:', {
      diceValue,
      pawnsOnBoard: pawnsOnBoard.length,
      pawnsInBase: pawnsInBase.length,
      pawnsFinished: pawnsFinished.length
    });

    // RULE 1: Only ONE pawn can be on board at a time
    if (pawnsOnBoard.length === 0) {
      // No pawn on board - unlock one if we have dice value 6 OR if all pawns are in base
      if (diceValue === 6 || pawnsInBase.length === pawns.length) {
        pawnToMove = pawnsInBase[0];
        needsUnlock = true;
        console.log('✅ Unlocking first pawn from base:', pawnToMove.id);
      } else {
        // Can't unlock without a 6
        console.log('❌ No pawn on board and dice is not 6, cannot move');
        
        // Mark dice as used
        if (uploadId) {
          await connection.execute(
            `UPDATE uploads SET isUsed = 1 WHERE id = ?`,
            [uploadId]
          );
        }

        return safeAck({
          ok: false,
          msg: `Need a 6 to unlock pawn. Your dice value of ${diceValue} has been consumed.`,
          autoCleared: true
        });
      }
    } else if (pawnsOnBoard.length === 1) {
      // Exactly one pawn on board - move it
      pawnToMove = pawnsOnBoard[0];
      
      // Check if this pawn can reach home
      const distanceToHome = calculateDistanceToHome(pawnToMove.currentPosition, pawnToMove.color);
      
      if (distanceToHome <= diceValue) {
        // Pawn will reach home
        const leftoverMoves = diceValue - distanceToHome;
        console.log(`✅ Pawn ${pawnToMove.id} will reach home with ${leftoverMoves} moves leftover`);
        
        // Move pawn home first
        movesToMake = distanceToHome;
        
        // After moving home, we'll unlock next pawn with leftover moves
        if (leftoverMoves > 0 && pawnsInBase.length > 0) {
          // We'll handle this after the first move completes
          socket.queuedMove = {
            boardId,
            playerId,
            userId,
            diceValue: leftoverMoves,
            uploadId: null // Already used
          };
        }
      }
    } else {
      // Multiple pawns on board - this shouldn't happen with our rules
      // Pick the one closest to home
      pawnToMove = pawnsOnBoard.sort((a, b) => {
        const distA = calculateDistanceToHome(a.currentPosition, a.color);
        const distB = calculateDistanceToHome(b.currentPosition, b.color);
        return distA - distB;
      })[0];
      
      console.log('⚠️ Multiple pawns on board (unexpected), moving closest to home:', pawnToMove.id);
    }

    if (!pawnToMove) {
      console.log('❌ No movable pawn found');
      return safeAck({
        ok: false,
        msg: "No movable pawn available",
      });
    }

    // Execute the move
    console.log(`🎯 Moving pawn ${pawnToMove.id} with ${movesToMake} steps`);
    
    // Call existing movePawn function
    await movePawn(io, socket, {
      boardId,
      pawnId: pawnToMove.id,
      playerId,
      userId,
      diceValue: movesToMake,
      uploadId,
      isAutoMove: true
    }, (moveResult) => {
      if (moveResult.ok) {
        // If there's a queued move (leftover from reaching home), execute it
        if (socket.queuedMove) {
          const queuedMove = socket.queuedMove;
          delete socket.queuedMove;
          
          console.log('🔄 Processing leftover moves:', queuedMove.diceValue);
          
          // Wait for animation to complete, then move next pawn
          setTimeout(() => {
            autoMovePawn(io, socket, queuedMove, () => {});
          }, 1000);
        }
        
        safeAck({
          ok: true,
          msg: "Pawn moved automatically",
          pawnId: pawnToMove.id,
          moves: movesToMake,
          needsUnlock
        });
      } else {
        safeAck(moveResult);
      }
    });

  } catch (error) {
    console.error("Error in autoMovePawn:", error);
    return safeAck({
      ok: false,
      msg: "Failed to auto-move pawn",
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



/**
 * Backend-only auto-move (no socket connection required)
 * Works even when no players are viewing the board
 * Handles leftover moves after reaching home
 */
export const autoMoveBackend = async (io, payload) => {
  console.log('🤖 Backend auto-move called:', payload);
  
  const { boardId, playerId, userId, diceValue, uploadId } = payload ?? {};

  if (!boardId || !playerId || !diceValue) {
    console.error('❌ Missing required fields for auto-move');
    return { ok: false, msg: "Missing required fields" };
  }

  let connection = null;

  try {
    connection = await db.getConnection();

    // Helper to calculate distance to home
    const calculateDistanceToHome = (currentPosition, color) => {
      if (!currentPosition || currentPosition === "0" || currentPosition === "finished") {
        return 999;
      }

      const match = currentPosition.match(/cell-area-(\d+)-id-(\d+)/);
      if (!match) return 999;

      const area = Number(match[1]);
      const cellId = Number(match[2]);

      const homeAreaByColor = { blue: 1, red: 2, green: 3, yellow: 4 };
      const homeArea = homeAreaByColor[color];

      // Calculate distance around the board to home lane entrance
      let distance = 0;
      let currentArea = area;
      let currentCell = cellId;

      // If already in home lane (cellId >= 7), calculate direct distance
      if (currentArea === homeArea && cellId >= 7) {
        if (cellId < 13) {
          return 13 - cellId; // Distance to finish (cell 13)
        }
        return 0; // Already finished
      }

      // Navigate to home lane entrance (area=homeArea, cell=7)
      while (!(currentArea === homeArea && currentCell === 7)) {
        if (distance > 100) return 999; // Safety

        currentCell++;
        distance++;

        if (currentCell > 18) {
          currentCell = 1;
          currentArea = (currentArea % 4) + 1;
        }
      }

      // Add home lane distance (from cell 7 to cell 13 = 6 more cells)
      distance += 6;

      return distance;
    };

    // Recursive function to handle moves with leftover logic
    const executeMove = async (remainingDiceValue, isFirstMove = true) => {
      console.log(`🎯 Executing move with dice value: ${remainingDiceValue}`);

      // Get current pawn state
      const [pawns] = await connection.execute(
        `SELECT * FROM pawns 
         WHERE boardId = ? AND playerId = ?
         ORDER BY type, id`,
        [boardId, playerId]
      );

      if (pawns.length === 0) {
        console.error('❌ No pawns found');
        return { ok: false, msg: "No pawns found" };
      }

      const pawnsOnBoard = pawns.filter(p => 
        (p.type === 'main' || p.type === 'home') && 
        p.currentPosition !== '0' && 
        p.currentPosition !== 'finished'
      );

      const pawnsInBase = pawns.filter(p => p.type === 'base' || p.currentPosition === '0');
      const pawnsFinished = pawns.filter(p => p.type === 'center' || p.currentPosition === 'finished');

      console.log('📊 Pawn status:', {
        remainingDiceValue,
        pawnsOnBoard: pawnsOnBoard.length,
        pawnsInBase: pawnsInBase.length,
        pawnsFinished: pawnsFinished.length
      });

      // All pawns finished
      if (pawnsFinished.length === 4) {
        console.log('✅ All 4 pawns finished!');
        
        // Mark upload as used
        if (isFirstMove && uploadId) {
          await connection.execute(
            `UPDATE uploads SET isUsed = 1 WHERE id = ?`,
            [uploadId]
          );
        }
        
        return { ok: true, msg: "All pawns finished" };
      }

      let pawnToMove = null;
      let movesToMake = remainingDiceValue;

      // CASE 1: No pawns on board - unlock one from base
      if (pawnsOnBoard.length === 0) {
        if (pawnsInBase.length > 0) {
          pawnToMove = pawnsInBase[0];
          console.log(`🔓 Unlocking pawn ${pawnToMove.id} from base (uses 1 move)`);
          
          // Unlocking uses 1 move, remaining moves are used to move forward
          movesToMake = 1;
          const leftoverMoves = remainingDiceValue - 1;

          // Execute unlock move
          const { movePawn } = await import('./movePawn.js');
          const mockSocket = { id: 'backend-auto-move' };

          const unlockResult = await new Promise((resolve) => {
            movePawn(io, mockSocket, {
              boardId,
              pawnId: pawnToMove.id,
              playerId,
              userId: userId || playerId,
              diceValue: movesToMake,
              uploadId: isFirstMove ? uploadId : null, // Only mark used on first move
              isAutoMove: true
            }, (result) => {
              resolve(result);
            });
          });

          if (!unlockResult.ok) {
            console.error('❌ Unlock failed:', unlockResult.msg);
            return unlockResult;
          }

          console.log(`✅ Pawn unlocked, ${leftoverMoves} moves remaining`);

          // If there are leftover moves, use them to move the newly unlocked pawn
          if (leftoverMoves > 0) {
            console.log(`🔄 Processing ${leftoverMoves} leftover moves...`);
            await new Promise(resolve => setTimeout(resolve, 100)); // Small delay
            return executeMove(leftoverMoves, false);
          }

          return unlockResult;
        } else {
          console.log('❌ No pawns in base to unlock');
          return { ok: false, msg: "No pawns available to move" };
        }
      }

      // CASE 2: One pawn on board - move it (check if it will reach home)
      if (pawnsOnBoard.length === 1) {
        pawnToMove = pawnsOnBoard[0];
        const distanceToHome = calculateDistanceToHome(pawnToMove.currentPosition, pawnToMove.color);

        console.log(`📏 Pawn ${pawnToMove.id} distance to home: ${distanceToHome}`);

        // Check if pawn will reach home with leftover moves
        if (distanceToHome <= remainingDiceValue && distanceToHome > 0) {
          movesToMake = distanceToHome;
          const leftoverMoves = remainingDiceValue - distanceToHome;

          console.log(`🏠 Pawn will reach home! Using ${movesToMake} moves, ${leftoverMoves} remaining`);

          // Move pawn home
          const { movePawn } = await import('./movePawn.js');
          const mockSocket = { id: 'backend-auto-move' };

          const homeResult = await new Promise((resolve) => {
            movePawn(io, mockSocket, {
              boardId,
              pawnId: pawnToMove.id,
              playerId,
              userId: userId || playerId,
              diceValue: movesToMake,
              uploadId: isFirstMove ? uploadId : null,
              isAutoMove: true
            }, (result) => {
              resolve(result);
            });
          });

          if (!homeResult.ok) {
            console.error('❌ Move to home failed:', homeResult.msg);
            return homeResult;
          }

          console.log(`✅ Pawn reached home, ${leftoverMoves} moves remaining`);

          // If there are leftover moves, unlock and move next pawn
          if (leftoverMoves > 0 && pawnsInBase.length > 0) {
            console.log(`🔄 Processing ${leftoverMoves} leftover moves for next pawn...`);
            await new Promise(resolve => setTimeout(resolve, 100));
            return executeMove(leftoverMoves, false);
          }

          return homeResult;
        } else {
          // Normal move - won't reach home
          movesToMake = remainingDiceValue;
          console.log(`➡️ Moving pawn ${pawnToMove.id} by ${movesToMake} steps`);
        }
      }

      // CASE 3: Multiple pawns on board (shouldn't happen, but handle it)
      if (pawnsOnBoard.length > 1) {
        // Pick closest to home
        pawnToMove = pawnsOnBoard.sort((a, b) => {
          const distA = calculateDistanceToHome(a.currentPosition, a.color);
          const distB = calculateDistanceToHome(b.currentPosition, b.color);
          return distA - distB;
        })[0];
        
        movesToMake = remainingDiceValue;
        console.log(`⚠️ Multiple pawns on board, moving closest to home: ${pawnToMove.id}`);
      }

      // Execute the move
      if (pawnToMove) {
        const { movePawn } = await import('./movePawn.js');
        const mockSocket = { id: 'backend-auto-move' };

        return new Promise((resolve) => {
          movePawn(io, mockSocket, {
            boardId,
            pawnId: pawnToMove.id,
            playerId,
            userId: userId || playerId,
            diceValue: movesToMake,
            uploadId: isFirstMove ? uploadId : null,
            isAutoMove: true
          }, (result) => {
            console.log(`✅ Move result:`, result);
            resolve(result);
          });
        });
      }

      return { ok: false, msg: "No pawn to move" };
    };

    // Start the recursive move execution
    const result = await executeMove(diceValue, true);
    return result;

  } catch (error) {
    console.error("❌ Error in backend auto-move:", error);
    return { ok: false, msg: error.message };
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

