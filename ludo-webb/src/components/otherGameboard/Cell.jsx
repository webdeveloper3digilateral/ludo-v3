import { CiStar } from "react-icons/ci";
import { FaHeart } from "react-icons/fa";

const Cell = ({ id, pawnsGroupedByPlayer, position }) => {

  const cellNum = Number.parseInt(id.split("-").pop(), 10);
  
  // helper: convert a position (string or number) to a cellId if possible
  const posToCellId = (pos) => {
    if (pos == null) return null;
    // if already a cell-id string (e.g. "cell-area-1-id-14"), use it
    if (typeof pos === "string" && pos.includes("-")) return pos;
    // fallback: null (can't resolve)
    return null;
  };

  // Build flatPawns
  const flatPawns = [];

  if (pawnsGroupedByPlayer && typeof pawnsGroupedByPlayer === "object") {
    Object.keys(pawnsGroupedByPlayer).forEach((playerId) => {
      const arr = pawnsGroupedByPlayer[playerId] || [];
      arr.pawns.forEach((pawn, idx) => {
        const cellId = posToCellId(pawn.currentPosition);
        if (cellId === id) { 
          flatPawns.push({ 
            id: pawn.id, 
            color: pawn.color,
            index: idx,
            cellId,
            hasHeart: pawn.hasHeart
          });
        }
      });
    });
  }

  const baseStyles =
    "w-full h-full border flex items-center justify-center text-xs font-semibold relative transition-all duration-200";

  // let bgColor = "";
  // if (position === "bottom" && (cellNum === 14 || (cellNum >= 8 && cellNum <= 12))) {
  //   bgColor = "bg-blue-600";
  // } else if (position === "left" && (cellNum === 14 || (cellNum >= 8 && cellNum <= 12))) {
  //   bgColor = "bg-red-600";
  // } else if (position === "top" && (cellNum === 14 || (cellNum >= 8 && cellNum <= 12))) {
  //   bgColor = "bg-green-600";
  // } else if (position === "right" && (cellNum === 14 || (cellNum >= 8 && cellNum <= 12))) {
  //   bgColor = "bg-yellow-400";
  // }
    let bgColor = "";
  if (position === "bottom" && (cellNum === 14 || (cellNum >= 8 && cellNum <= 12))) {
    bgColor = "bg-linear-to-r from-[#65a8df] to-[#4675b8]";
  } else if (position === "left" && (cellNum === 14 || (cellNum >= 8 && cellNum <= 12))) {
    bgColor = "bg-linear-to-r from-[#a32430] to-[#d33b2e]";
  } else if (position === "top" && (cellNum === 14 || (cellNum >= 8 && cellNum <= 12))) {
    bgColor = "bg-linear-to-r from-[#39673d] to-[#6fb353]";
  } else if (position === "right" && (cellNum === 14 || (cellNum >= 8 && cellNum <= 12))) {
    bgColor = "bg-linear-to-r from-[#efc531] to-[#fff350]";
  }

  // Calculate horizontal offset for overlapping pawns
  const getOverlapOffset = (index, total) => {
    if (total === 1) return 0;
    // Distribute pawns with 50% overlap
    const pawnWidth = 16; // w-4 = 16px
    const overlapAmount = pawnWidth * 0.5; // 50% overlap
    const totalWidth = pawnWidth + (total - 1) * overlapAmount;
    const startOffset = -totalWidth / 2 + pawnWidth / 2;
    return startOffset + index * overlapAmount;
  };

  return (
    <div
      id={id}
      className={`${baseStyles} ${bgColor} ${
          cellNum === 7 || cellNum === 18 || cellNum === 3
            ? "border border-red-500"
            : "border-[0.5px] border-black/30"
        }`}
    >
      {cellNum === 4 && (
        <CiStar className="absolute inset-0 m-auto w-6 h-6 text-yellow-500" />
      )}

{(cellNum >= 8 && cellNum < 13) && (
  <div className="absolute top-1/2 left-1/2 w-3 h-3 bg-white/30 
    -translate-x-1/2 -translate-y-1/2 rotate-45" />
)}

{cellNum === 14 && (
  <div className="absolute top-1/2 left-1/2 w-3 h-3 bg-white 
    -translate-x-1/2 -translate-y-1/2 rotate-45" />
)}

{cellNum === 3 && (
  <span className="absolute top-1/2 left-1/2 text-red-500 bg-white
    -translate-x-1/2 -translate-y-1/2 text-xs font-bold">
    -1
  </span>
)}

{cellNum === 7 && (
  <span className="absolute top-1/2 left-1/2 text-red-500 bg-white
    -translate-x-1/2 -translate-y-1/2 text-xs font-bold">
    -6
  </span>
)}

{cellNum === 18 && (
  <span className="absolute top-1/2 left-1/2 text-red-500 bg-white
    -translate-x-1/2 -translate-y-1/2 text-xs font-bold">
    -3
  </span>
)}

      <div className="relative flex items-center justify-center w-full h-full">
        {flatPawns.map((pawn, i) => {
          const offset = getOverlapOffset(i, flatPawns.length);

          return (
            <div 
              key={pawn.id + "-" + i} 
              className="absolute w-4 h-4"
              style={{ 
                left: `calc(50% + ${offset}px)`,
                transform: 'translateX(-50%)',
                zIndex: i + 50
              }}
            >
              <span className="pointer-events-none absolute inset-0 rounded-full border border-gray-400" />
              <button
                className="w-full h-full relative block pawn"
              >
                <div className="relative w-full h-full rounded-full">
                  {pawn.hasHeart ?( 
                    <FaHeart
                      className="
                        absolute -top-4 left-0.5 -translate-x-1/2 
                        rotate-[-20deg] z-1000
                        drop-shadow-[0_0_2px_white]
                      "
                      color="#ff1744"
                      size={10}
                    />
                    ):null
                  }
                  <img
                    src={`gameAssets/pawn-${pawn.color}.png`}
                    alt={`pawn-${pawn.color}`}
                    className={`absolute top-1/2 left-1/2 -translate-x-1/2  max-w-none w-7 h-7 -translate-y-6`}
                  />
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Cell;