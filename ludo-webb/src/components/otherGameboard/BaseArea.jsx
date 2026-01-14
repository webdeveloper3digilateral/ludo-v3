import { useMemo } from "react";
import { formatPlayerName } from "../../utils/formatPlayerName";

const BaseArea = ({ pawnsGroupedByPlayer, allDiceValues, position, color, players }) => {
  const bgClasses = {
    bottomLeft: "bg-linear-to-r from-[#65a8df] to-[#4675b8]",
    topLeft: "bg-linear-to-r from-[#a32430] to-[#d33b2e]",
    topRight: "bg-linear-to-r from-[#39673d] to-[#6fb353]",
    bottomRight: "bg-linear-to-r from-[#efc531] to-[#fff350]",
  };

  // --- derive player info for this color from pawnsGroupedByPlayer ---
  const playerEntry = useMemo(() => {
    if (!pawnsGroupedByPlayer || typeof pawnsGroupedByPlayer !== "object") return null;
    for (const [pid, info] of Object.entries(pawnsGroupedByPlayer)) {
      if ((info.color || "").toLowerCase() === (color || "").toLowerCase()) {
        return { playerId: pid, info };
      }
    }
    return null;
  }, [pawnsGroupedByPlayer, color]);

  // Find the player for this color from players array
  const playerForColor = useMemo(() => {
    if (!players || !playerEntry) return null;
    return players.find(p => p.playerId === playerEntry.playerId);
  }, [players, playerEntry]);

  const pawnsForPlayer = playerEntry?.info?.pawns ?? [];

  // Build slots: there are 4 placeholders. A slot is "hasPawn" when there's a pawn at that index
  // and that pawn is of type 'base' or currentPosition === "0" (treat as base).
  const slots = Array.from({ length: 4 }, (_, idx) => {
    const pawn = pawnsForPlayer[idx];
    if (!pawn) return false;
    return pawn.type === "base" || String(pawn.currentPosition) === "0";
  });

  // Render player name inside the base area
  const renderPlayerName = () => {
    if (!playerForColor) return null;
    
    const playerName = formatPlayerName(playerForColor.playerName);
    
    if (position === "topLeft") {
      return (
        <div className="absolute top-1 left-1 text-white flex items-center gap-1">
          <img src="/gameAssets/pawn-white.png" alt="pawn" className="w-1.5 h-auto" />
          <span className="text-[8.5px] -mb-1">{playerName}</span>
        </div>
      );
    }
    
    if (position === "topRight") {
      return (
        <div className="absolute top-1 right-1 text-white flex flex-row-reverse items-center gap-1">
          <img src="/gameAssets/pawn-white.png" alt="pawn" className="w-1.5 h-auto" />
          <span className="text-[8.5px] -mb-1">{playerName}</span>
        </div>
      );
    }
    
    if (position === "bottomLeft") {
      return (
        <div className="absolute bottom-1 left-1 text-white flex items-center gap-1">
          <img src="/gameAssets/pawn-white.png" alt="pawn" className="w-1.5 h-auto" />
          <span className="text-[8.5px] -mb-1">{playerName}</span>
        </div>
      );
    }
    
    if (position === "bottomRight") {
      return (
        <div className="absolute bottom-1 right-1 text-white flex flex-row-reverse items-center gap-1">
          <img src="/gameAssets/pawn-white.png" alt="pawn" className="w-1.5 h-auto" />
          <span className="text-[8.5px] -mb-1">{playerName}</span>
        </div>
      );
    }
    
    return null;
  };

  return (
    <div
      className={`
        ${bgClasses[position]}
        px-4 py-4 relative
      `}
    >
      {renderPlayerName()}
      <div
        className={`
          aspect-square h-full rounded-full
          grid grid-cols-2 grid-rows-2
          place-items-center gap-4 p-4 bg-white
        `}
      >
        {Array.from({ length: 4 }).map((_, idx) => {
          const hasPawn = !!slots[idx];

          return (
            <PawnPlaceholder
              key={idx}
              color={color}
              position={position}
              hasPawn={hasPawn}
            />
          );
        })}
      </div>
    </div>
  );
};

export default BaseArea;

const PawnPlaceholder = ({ hasPawn, position }) => {
  const placeholderColors = {
    bottomLeft: "bg-linear-to-r from-[#65a8df] to-[#4675b8]",
    topLeft: "bg-linear-to-r from-[#a32430] to-[#d33b2e]",
    topRight: "bg-linear-to-r from-[#39673d] to-[#6fb353]",
    bottomRight: "bg-linear-to-r from-[#efc531] to-[#fff350]",
  };

  const pawnColors = {
    bottomLeft: "blue",
    topLeft: "red",
    topRight: "green",
    bottomRight: "yellow",
  };

  return (
    <div className="relative">
      <div
        className={`relative w-7 h-7 flex items-center justify-center aspect-square rotate-45 border-2 border-white ${placeholderColors[position]} shadow-xl overflow-visible`}
      >
        {hasPawn && (
          <span className="pointer-events-none absolute inset-1 rounded-full border border-gray-400" />
        )}
        {hasPawn ? (
          <img
            src={`/gameAssets/pawn-${pawnColors[position]}.png`}
            alt="pawn"
            className="
              absolute inset-0
              w-[135%] h-auto max-w-none
              object-contain
              -top-3 -left-[13px] -rotate-45
            "
          />
        ) : (
          <div className="w-3 h-3" />
        )}
      </div>
    </div>
  );
};
