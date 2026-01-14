export default function handleFinalPos(
    currentPosition,
    diceValue,
    color,
    type
) {
  let finalPosition;
  let finalType;
  let finalCellNum;
  let isSafe = 0;
  let moves = 0;

  const AREAS = 4;
  const MAX_ID_PER_AREA = 18;
  const SAFE_IDS = new Set([14, 4]);

  const homeAreaIdByColor = {
    blue: 1,
    red: 2,
    green: 3,
    yellow: 4,
  };

  const startPosition = `cell-area-${homeAreaIdByColor[color]}-id-14`;

  // ===== helper to build position string =====
  const toCell = ({ areaId, cellNum }) => {
    if (cellNum === null || areaId === null) return "finished";
    return `cell-area-${areaId}-id-${cellNum}`;
  };

  // ===== parse currentPosition for main / home =====
  let areaId = null;
  let cellNum = null;

  if (currentPosition && currentPosition !== "0") {
    const parts = currentPosition.split("-");
    areaId = Number.parseInt(parts[2], 10);
    cellNum = Number.parseInt(parts[4], 10);
  }

  const stepForward = ({ areaId, cellNum }) => {
    if (areaId == null || cellNum == null) {
      return { areaId: null, cellNum: null };
    }
    let nextCellNum;
    let nextAreaId = areaId;

    if (cellNum === 7 && areaId !== homeAreaIdByColor[color]) {
      // jump from 7 → 13 for non-home areas
      nextCellNum = 13;
    } else if (cellNum === 12) {
      // reach center
      nextCellNum = null;
    } else {
      nextCellNum = cellNum + 1;
    }

    if (nextCellNum === null) {
      return { areaId: null, cellNum: null };
    }

    if (nextCellNum > MAX_ID_PER_AREA) {
      nextCellNum = 1;
      nextAreaId = (areaId % AREAS) + 1;
    }

    return { areaId: nextAreaId, cellNum: nextCellNum };
  };
  
  if ((type === "main" || type === "home") && currentPosition === "0") {
    return {
      error: true,
      message: "Invalid state: main/home pawn cannot have position '0'.",
    };
  }

  // ===== base → start cell =====
  if (type === "base" && currentPosition === "0") {
    if (diceValue === 6) {
      finalPosition = startPosition;
      finalType = "main";
      isSafe = 1;
      finalCellNum = 14;
    } else {
      finalPosition = currentPosition;
      finalType = "base";
      isSafe = 1;
      finalCellNum = null;
    }
    return { 
      finalPosition, 
      finalType, 
      isSafe, 
      moves, 
      startPosition, 
      finalCellNum
    };
  }

  if (type === "main" || type === "home") {
    let pos = { areaId, cellNum };

    for (let s = 0; s < diceValue; s++) {
      pos = stepForward(pos);

      // reached center / finished
      if (pos.cellNum === null || pos.areaId === null) {
        finalPosition = toCell(pos); // "finished"
        finalType = "center";
        isSafe = 1;
        moves = diceValue;
        finalCellNum = null;
        return { 
          finalPosition,
          finalType, 
          isSafe,
          moves,
          startPosition, 
          finalCellNum
        };
      }
    }

    finalPosition = toCell(pos);
    moves = diceValue;
    finalCellNum = pos.cellNum;

    if (pos.cellNum >= 8 && pos.cellNum <= 12) {
      finalType = "home";
      isSafe = 1;
    } else {
      finalType = "main";
      isSafe = SAFE_IDS.has(pos.cellNum) ? 1 : 0;
    }
    
    return { 
      finalPosition, 
      finalType, 
      isSafe, 
      moves, 
      startPosition, 
      finalCellNum
    };
  }
}
