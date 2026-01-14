const POS = {
  blue: { top: 83, left: 50 }, // bottom
  red: { top: 50, left: 18 }, // left
  green: { top: 16, left: 50 }, // top
  yellow: { top: 45, left: 83 }, // right
};

// 50% overlap spacing in % of container (tweak to fit w-5/h-5)
const pawnSizePct = 20;
const overlap = pawnSizePct * 0.5;

const getDirectionalOffset = (idx, total, color) => {
  if (total === 1) return { offsetX: 0, offsetY: 0 };

  const totalSpan = pawnSizePct + (total - 1) * overlap;
  const start = -totalSpan / 2 + pawnSizePct / 2;
  const delta = start + idx * overlap;

  // top/bottom → horizontal, left/right → vertical
  switch (color) {
    case "green": // top
    case "blue":  // bottom
      return { offsetX: delta, offsetY: 0 };
    case "red":   // left
    case "yellow":// right
      return { offsetX: 0, offsetY: delta };
    default:
      return { offsetX: 0, offsetY: 0 };
  }
};

const isFinished = (pos) =>
  pos === "finished" ||
  pos === null ||
  (typeof pos === "string" && /-id-(?:null|19)$/.test(pos));

const HomeArea = ({ pawnsGroupedByPlayer = {} }) => {
  let boardId;
  const finishedByColor = { blue: [], red: [], green: [], yellow: [] };

  Object.values(pawnsGroupedByPlayer).forEach((entry) => {
    const color = (entry.displayColor || "").toLowerCase();
    if (!["blue", "red", "green", "yellow"].includes(color)) return;

    (entry.pawns || []).forEach((pawn) => {
      boardId = pawn.boardId;
      if (isFinished(pawn.currentPosition)) {
        finishedByColor[color].push(pawn);
      }
    });
  });

  const renderPawns = (color) => {
    const finishedPawns = finishedByColor[color] || [];
    const total = finishedPawns.length;
    if (total === 0) return null;

    const basePos = POS[color];

    return finishedPawns.map((pawn, arrayIdx) => {
      const { offsetX, offsetY } = getDirectionalOffset(arrayIdx, total, color);

      return (
        <img
          key={`${color}-${pawn.id}`}
          src={`/gameAssets/pawn-${color}.png`}
          alt={`finished-${color}`}
          className="w-5 h-5 absolute transition-all duration-300"
          style={{
            top: `calc(${basePos.top}% + ${offsetY}%)`,
            left: `calc(${basePos.left}% + ${offsetX}%)`,
            transform: "translate(-50%, -50%)",
            zIndex: 50 + arrayIdx,
            pointerEvents: "none",
          }}
        />
      );
    });
  };

  return (
    <div className="relative w-full h-full aspect-square overflow-hidden">
      {/* background triangles */}
            <div className="absolute inset-0 bg-[#ff6600] clip-top-right z-10" />
      <div className="absolute inset-0 bg-[#009933] clip-top-left z-20" />
      <div className="absolute inset-0 bg-[#cc0000] clip-bottom-left z-30" />
      <div className="absolute inset-0 bg-[#0066cc] clip-bottom-right z-40" />

      {/* board id badge */}
      {/* <div className="absolute inset-0 flex items-center justify-center z-50">
        <div className="bg-white/90 backdrop-blur-sm rounded-full w-8 h-8 flex items-center justify-center shadow-lg border-2 border-gray-300">
          <span className="text-sm font-bold text-gray-700">{boardId}</span>
        </div>
      </div> */}
      {/* <div className="absolute inset-0 flex items-center justify-center z-50">
        <div className="
    w-10 h-10
    rounded-full
    bg-gradient-to-br from-gray-100 to-gray-300
    flex items-center justify-center
    border-[3px] border-gray-600
    shadow-lg
  ">
          <span
            className="
        text-[15px]
        font-black
        text-gray-900
      "
            style={{ fontFamily: "Orbitron, sans-serif" }}
          >
            {boardId}
          </span>
        </div>
      </div> */}



      {/* pawns */}
      {renderPawns("green")}
      {renderPawns("yellow")}
      {renderPawns("red")}
      {renderPawns("blue")}
    </div>
  );
};

export default HomeArea;
