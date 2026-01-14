import { useMemo, useState, useEffect, useRef } from "react";
import { TurnClock } from "./TurnClock";

const BaseArea = ({
  diceValue,
  pawnsGroupedByPlayer,
  position,
  color,
  onPawnClick,
  activePlayers,
  turnState,
  turnSecondsLeft,
  isViewOnly,
  onJoinAsActive,
  socket,
  boardId,
  teamName,
  loggedInMrStats
}) => {
  const myId = useMemo(() => {
    try {
      const c =
        typeof globalThis.window !== "undefined"
          ? globalThis.localStorage.getItem("user")
          : null;
      const parsed = c ? JSON.parse(c) : {};
      if (!parsed) return null;
      return parsed.role === "FLM" ? parsed.id : parsed.flmId;
    } catch {
      return null;
    }
  }, []);

  const bgClasses = {
    bottomLeft: "bg-[#0066cc]",
    topLeft: "bg-[#cc0000]",
    topRight: "bg-[#009933]",
    bottomRight: "bg-[#ff6600]",
  };

  const ringBorderColor = {
    bottomLeft: "border-blue-600",
    topLeft: "border-red-600",
    topRight: "border-green-400",
    bottomRight: "border-yellow-600",
  };
  

  const playerEntry = useMemo(() => {
    if (!pawnsGroupedByPlayer || typeof pawnsGroupedByPlayer !== "object")
      return null;
    for (const [pid, info] of Object.entries(pawnsGroupedByPlayer)) {
      if ((info.color || "").toLowerCase() === (color || "").toLowerCase()) {
        return { playerId: pid, info };
      }
    }

    return null;
  }, [pawnsGroupedByPlayer, color]);

  const pawnsForPlayer = playerEntry?.info?.pawns ?? [];

   const userRole = useMemo(() => {
    try {
      const c =
        typeof globalThis.window !== "undefined"
          ? globalThis.localStorage.getItem("user")
          : null;
      const parsed = c ? JSON.parse(c) : {};
      return parsed?.role || null;
    } catch {
      return null;
    }
  }, []);

  

  // ✅ Calculate number of pawns that reached home (type = 'center')
  const pawnsInHome = useMemo(() => {
    console.log(
      // "Calculating pawnsInHome for colorrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr:",
      color,
      { pawnsForPlayer }
    );
    return pawnsForPlayer.filter(
      (p) => p.type === "center" || p.currentPosition === "finished"
    ).length;
  }, [pawnsForPlayer]);

  const totalMoves = useMemo(() => {
    return pawnsForPlayer.reduce((sum, pawn) => sum + (pawn.moves || 0), 0);
  }, [pawnsForPlayer]);

  // ✅ Calculate ranking based on total moves across all teams
  const teamRanking = useMemo(() => {
    if (!pawnsGroupedByPlayer || typeof pawnsGroupedByPlayer !== "object") {
      return null;
    }

    // Calculate total moves for each team
    const teamsWithMoves = Object.entries(pawnsGroupedByPlayer).map(
      ([playerId, info]) => {
        const totalMoves = (info.pawns || []).reduce(
          (sum, pawn) => sum + (pawn.moves || 0),
          0
        );
        return {
          playerId,
          color: info.color,
          totalMoves,
        };
      }
    );

    // Sort by total moves (descending - highest first)
    // ✅ Add secondary sort by playerId for consistent tiebreaking
    teamsWithMoves.sort((a, b) => {
      if (b.totalMoves !== a.totalMoves) {
        return b.totalMoves - a.totalMoves;
      }
      // If moves are equal, sort by playerId for consistent ordering
      return a.playerId.localeCompare(b.playerId);
    });

    // ✅ Assign ranks sequentially (1, 2, 3, 4) - no ties
    teamsWithMoves.forEach((team, index) => {
      team.rank = index + 1;
    });

    // Find current team's rank
    const currentTeam = teamsWithMoves.find(
      (t) => t.color?.toLowerCase() === color?.toLowerCase()
    );

    return currentTeam?.rank || null;
  }, [pawnsGroupedByPlayer, color]);

  
   const isMyTeam = useMemo(() => {
    if (!playerEntry || !myId) return false;
    return playerEntry.playerId === myId;
  }, [playerEntry, myId]);

  // ✅ Determine what moves to show in the white box
  const displayMoves = useMemo(() => {
    // If it's the logged-in user's team and they're an MR
    if (isMyTeam && userRole === "MR" && loggedInMrStats?.mrBoardMoves !== undefined) {
      return loggedInMrStats.mrBoardMoves;
    }
    // Otherwise show team total
    return totalMoves;
  }, [isMyTeam, userRole, loggedInMrStats, totalMoves]);

  // ✅ Badge styling based on rank (no emojis, text only)
  const getBadgeConfig = (rank) => {
    const configs = {
      1: {
        // bg: "bg-yellow-500",
        border: "border-yellow-600",
        text: "text-white",
        display: "1",
      },
      2: {
        // bg: "bg-yellow-500",
        border: "border-yellow-600",
        text: "text-white",
        display: "2",
      },
      3: {
        // bg: "bg-yellow-500",
        border: "border-yellow-600",
        text: "text-white",
        display: "3",
      },
      4: {
        // bg: "bg-yellow-500",
        border: "border-yellow-600",
        text: "text-white",
        display: "4",
      },
    };
    return configs[rank] || null;
  };

  const badgeConfig = teamRanking ? getBadgeConfig(teamRanking) : null;

  const colorPawnIds = pawnsForPlayer.map((p) => p.id);

  const myPawnIds =
    (pawnsGroupedByPlayer &&
      pawnsGroupedByPlayer[myId]?.pawns?.map((p) => p.id)) ||
    [];
  const activePlayer = activePlayers.find((player) => player.color === color);
  // console.log("Active Player in BaseArea:::::::::::::::::::::::::::::::::", activePlayer);
  const isActive = myPawnIds.some((id) => colorPawnIds.includes(id));
  // console.log("BaseArea isActive calculationnnnnnnnnnnnnnnnnnnnn:", { isActive, myPawnIds, colorPawnIds });
  // const [showJoinDropdown, setShowJoinDropdown] = useState(false);
  // const isAwaitingPlayer = activePlayer?.isAwaiting === true;
  const dropdownRef = useRef(null);
  const modalRef = useRef(null);

  // console.log(
  //   "BaseArea Render!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!",
  //   pawnsGroupedByPlayer
  // );

  // const handleJoinClick = () => {
  //   if (onJoinAsActive) {
  //     onJoinAsActive();
  //   }
  //   setShowJoinDropdown(false);
  // };

  // useEffect(() => {
  //   const handleClickOutside = (event) => {
  //     if (modalRef.current && modalRef.current.contains(event.target)) {
  //       return;
  //     }
  //     if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
  //       setShowJoinDropdown(false);
  //     }
  //   };

  //   if (showJoinDropdown) {
  //     document.addEventListener("mousedown", handleClickOutside);
  //   }

  //   return () => {
  //     document.removeEventListener("mousedown", handleClickOutside);
  //   };
  // }, [showJoinDropdown]);

  const slots = Array.from({ length: 4 }, (_, idx) => {
    const pawn = pawnsForPlayer[idx];
    if (!pawn) return false;

    const isBase = pawn.type === "base" || String(pawn.currentPosition) === "0";

    // console.log("🏠 BaseArea pawn check:", {
    //   idx,
    //   pawnId: pawn.id,
    //   type: pawn.type,
    //   currentPosition: pawn.currentPosition,
    //   isBase,
    // });

    return isBase;
  });

  // console.log("🔍 BaseArea showHints calculation:", {
  //   color,
  //   position,
  //   isViewOnly,
  //   diceValue,
  //   "slots.some(Boolean)": slots.some(Boolean),
  //   isActive,
  //   myId,
  //   myPawnIds,
  //   colorPawnIds,
  //   pawnsForPlayer: pawnsForPlayer.map((p) => ({
  //     id: p.id,
  //     type: p.type,
  //     currentPosition: p.currentPosition,
  //   })),
  //   activePlayers,
  //   showHints:
  //     !isViewOnly && diceValue === 6 && slots.some(Boolean) && isActive,
  // });

  const showHints =
    !isViewOnly && diceValue === 6 && slots.some(Boolean) && isActive;

  const renderPlayerDetails = () => {
    // Early return if no player entry exists for this color
    if (!playerEntry) return null;

    const playerNameDisplay = (
      <div className="relative" ref={dropdownRef}></div>
    );

    if (position === "topLeft") {
      return (
        <div className="absolute top-1 left-1 text-white flex items-start justify-between w-full pr-2">
          {playerNameDisplay}
          <TurnClock
            secondsLeft={turnSecondsLeft}
            totalSeconds={30}
            isVisible={
              turnState.mode === "turn" &&
              turnState.currentTurnPlayerId === playerEntry.playerId
            }
          />
        </div>
      );
    }

    if (position === "topRight") {
      return (
        <div className="absolute top-1 right-1 text-white flex flex-row-reverse items-start justify-between w-full pl-2">
          <div
            className="relative flex flex-row-reverse items-center gap-1"
            ref={dropdownRef}
          ></div>
          <TurnClock
            secondsLeft={turnSecondsLeft}
            totalSeconds={30}
            isVisible={
              turnState.mode === "turn" &&
              turnState.currentTurnPlayerId === playerEntry.playerId
            }
          />
        </div>
      );
    }

    if (position === "bottomLeft") {
      return (
        <div className="absolute bottom-1 left-1 text-white flex items-end justify-between w-full pr-2">
          {playerNameDisplay}
          <TurnClock
            secondsLeft={turnSecondsLeft}
            totalSeconds={30}
            isVisible={
              turnState.mode === "turn" &&
              turnState.currentTurnPlayerId === playerEntry.playerId
            }
          />
        </div>
      );
    }

    if (position === "bottomRight") {
      return (
        <div className="absolute bottom-1 right-1 text-white flex flex-row-reverse items-end justify-between w-full pl-2">
          <div className="flex flex-row-reverse items-center gap-1"></div>
          <TurnClock
            secondsLeft={turnSecondsLeft}
            totalSeconds={30}
            isVisible={
              turnState.mode === "turn" &&
              turnState.currentTurnPlayerId === playerEntry.playerId
            }
          />
        </div>
      );
    }

    return null;
  };

  const isMyTurn = playerEntry ? turnState.currentTurnPlayerId === playerEntry.playerId : false;

  const pawnColors = {
    bottomLeft: "blue",
    topLeft: "red",
    topRight: "green",
    bottomRight: "yellow",
  };

 return (
    <div
      className={`
        ${bgClasses[position]}
        px-1 py-0 relative
        ${isMyTurn ? "blink-turn" : ""}
      `}
    >
      {renderPlayerDetails()}

      <div className="h-full flex flex-col items-center justify-center gap-1">
        {/* Ranking Badge */}
        {badgeConfig && (
          <div className="absolute top-2 left-[-6px] translate-x-1/2 z-20">
            <span
              className={`${badgeConfig.bg} border-2 ${badgeConfig.border} w-4 h-4 text-[12px] ${badgeConfig.text} font-bold rounded-full flex items-center justify-center shadow-md`}
            >
              {badgeConfig.display}
            </span>
          </div>
        )}

        {/* Main White Box */}
        {/* <div className="border-1 p-2 rounded-lg border-white"> */}
        <div className="relative w-28 h-28 rounded-lg bg-white flex flex-col items-center justify-center shadow-lg overflow-visible">
          <div className="relative z-10 w-full h-full bg-[#ffffff] rounded-lg flex flex-col items-center justify-center gap-2 p-2">
            {/* Moves and Home in Row at Top */}
            <div className="flex flex-row gap-3 items-center justify-center">
              <span className="text-[10px] sm:text-sm flex flex-row gap-0.5 sm:gap-1 items-center font-semibold">
                <img src="/gameAssets/moves.png" alt="" className="w-4 h-4" />
                {displayMoves}
              </span>
              <span className="text-[10px] sm:text-sm flex flex-row gap-0.5 sm:gap-1 items-center font-semibold">
                <img src="/icons/ghar.png" alt="" className="w-3 h-3" />
                {pawnsInHome}
              </span>
            </div>

            {/* Team Logo in Middle or Vacant Text */}
            {activePlayer?.teamName ? (
              <img
                src={`/teamLogo/${activePlayer.teamName}.png`}
                alt={`${teamName || activePlayer.teamName} logo`}
                className="w-12 h-12 object-contain"
              />
            ) : !playerEntry ? (
              <span className="text-gray-500 text-sm font-bold uppercase tracking-wide">Vacant</span>
            ) : null}

            {/* Pawns at Bottom */}
            <div className="flex items-center justify-center gap-[-10px]">
              {Array.from({ length: 4 }).map((_, idx) => {
                const hasPawn = !!slots[idx];
                const pawn = pawnsForPlayer[idx];
                const pawnId = pawn?.id ?? null;
                const pawnMoves = pawn?.moves || 0;
                const hint = showHints && hasPawn;

                return (
                  <div key={idx} className="relative flex flex-col items-center">
                    {hasPawn && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            console.log("🏠 BASE PAWN CLICKED!", {
                              pawnId,
                              hasPawn,
                              hint,
                            });
                            if (hint) {
                              onPawnClick(pawnId);
                            }
                          }}
                          className={`relative w-6 h-6 flex items-center justify-center ${
                            hint ? "cursor-pointer" : "cursor-default"
                          }`}
                          aria-label="Unlock pawn"
                        >
                          {hint && (
                            <span
                              className={`absolute inset-0 rounded-full border-2 border-white border-dashed ${ringBorderColor[position]} spin-ring`}
                            />
                          )}
                          <img
                            src={`/gameAssets/pawn-${pawnColors[position]}.png`}
                            alt="pawn"
                            className="w-full h-full object-contain"
                          />
                        </button>

                        {/* Individual Pawn Moves */}
                        {/* <span className="text-[8px] font-bold text-gray-700 mt-0.5">
                          {pawnMoves}
                        </span> */}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {/* </div> */}

        {/* ✅ "You" section - Only show for logged-in user's team (bottom left) AND if they're an MR */}
        {isMyTeam && userRole === "MR" && position === "bottomLeft" && (
          <div className="flex items-center gap-1 bg-white/20 backdrop-blur-sm px-1 py-0 rounded-lg mb-[-16px] mt-[-4px]">
            <span className="text-[10px] font-semibold text-white">You</span>
            <img src="/gameAssets/moves.png" alt="" className="w-3 h-3" />
            <span className="text-[10px] font-bold text-white">
              {loggedInMrStats?.mrBoardMoves || 0}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};


export default BaseArea;

