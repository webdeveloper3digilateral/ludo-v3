export default function handleDangerZoneMove(currentPosition) {
  if (!currentPosition || currentPosition === "0") {
    return { newPosition: currentPosition, movesLost: 0 };
  }

  const toCell = (areaId, cellNum) => {
    if (cellNum === null || areaId === null) return "finished";
    return `cell-area-${areaId}-id-${cellNum}`;
  };

  const parts = currentPosition.split("-");
  const areaId = Number(parts[2]);
  const cellNum = Number(parts[4]);

  // // 3 → 2  (lose 1 moves)
  // if (cellNum === 3) {
  //   return {
  //     newPosition: toCell(areaId, cellNum - 1),
  //     movesLost: 1
  //   };
  // }
  
  // // 7 → 1  (lose 6 moves)
  // if (cellNum === 7) {
  //   return {
  //     newPosition: toCell(areaId, cellNum - 6),
  //     movesLost: 6 
  //   };
  // }  

  // // 18 → 15 (lose 3 moves) 
  // if (cellNum === 18) { 
  //   return {
  //     newPosition: toCell(areaId, cellNum - 3), 
  //     movesLost: 3
  //   };
  // }
 
  // Default: no penalty
  return {    
    newPosition: currentPosition,
    movesLost: 0
  };
}
