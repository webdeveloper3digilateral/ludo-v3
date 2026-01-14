import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import BoardGrid from "../components/otherGameBoard/BoardGrid";
import DiceForOther from "../components/myGameBoard/Dice3DForOther";
import axios from "axios";
import toast from "react-hot-toast";
import { FaCrown } from "react-icons/fa";
import { useSwipeable } from "react-swipeable";
import { IoChevronBack, IoChevronForward, IoRefresh } from "react-icons/io5";
import { MdLocationOff } from "react-icons/md";
import { formatPlayerName } from "../utils/formatPlayerName";
import { formatTimeToParts } from "../utils/formatTimeToParts";
import { io } from "socket.io-client";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";
const COLORS = ["blue", "red", "green", "yellow"];

const OtherGameBoard = () => {
  const [pawns, setPawns] = useState([]);
  const [user, setUser] = useState(null);
  const [playerStats, setPlayerStats] = useState([]);
  const [boardId, setBoardId] = useState(null);
  const [allDiceValues, setAllDiceValues] = useState([]);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [loading, setLoading] = useState(false);
  const [boardStatus, setBoardStatus] = useState(null);
  const [startTime, setStartTime] = useState(null);
  const [endTime, setEndTime] = useState(null);
  const [rollingPlayerId, setRollingPlayerId] = useState([]);

  // Socket ref
  const socketRef = useRef(null);
  const boardIdRef = useRef(null);

  // Keep boardIdRef in sync
  useEffect(() => {
    boardIdRef.current = boardId;
  }, [boardId]);

  // Banner message state (for temporary messages)
  const [bannerMessage, setBannerMessage] = useState(null);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [bannerExiting, setBannerExiting] = useState(false);
  const bannerTimeoutRef = useRef(null);

  // Helper function to show banner message with animation
  const showBannerMessage = useCallback((message, duration = 3000) => {
    // Clear any existing timeout
    if (bannerTimeoutRef.current) {
      clearTimeout(bannerTimeoutRef.current);
    }

    // Reset exit state
    setBannerExiting(false);

    // Set message and start hidden (off-screen left)
    setBannerMessage(message);
    setBannerVisible(false);

    // Use requestAnimationFrame to ensure DOM update before animation
    requestAnimationFrame(() => {
      // Slide in from left
      setBannerVisible(true);

      // Hide banner after duration (slide out to right)
      bannerTimeoutRef.current = setTimeout(() => {
        setBannerExiting(true); // Mark as exiting (slide out to right)
        setBannerVisible(false);
        // Clear message after animation completes
        setTimeout(() => {
          setBannerMessage(null);
          setBannerExiting(false);
        }, 300); // Wait for slide-out animation
      }, duration);
    });
  }, []);

  // Load user from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("user");
    let parsedUser = null;
    try {
      parsedUser = saved ? JSON.parse(saved) : null;
    } catch {
      console.error("Failed to parse user from localStorage");
    }
    setUser(parsedUser);
  }, []);

  // Fetch game state function
  const fetchGameState = async (
    creator,
    direction = null,
    currentBoardId = null
  ) => {
    if (!creator) return;

    setLoading(true);
    try {
      const payload = { creator };

      if (direction) {
        payload.direction = direction;
      }

      if (currentBoardId) {
        payload.currentBoardId = currentBoardId;
      }

      const res = await axios.post(
        `${BASE_URL}/api/flm/boards/navigate`,
        payload
      );

      if (res.data?.success) {
        const data = res.data.data;

        setPawns(data?.pawns ?? []);
        setPlayerStats(data?.players ?? []);
        setBoardId(data?.boardId ?? null);
        setHasNext(data?.hasNext ?? false);
        setHasPrevious(data?.hasPrevious ?? false);
        setBoardStatus(data?.boardStatus ?? null);
        setStartTime(data?.startTime ?? null);
        setEndTime(data?.endTime ?? null);

        const modifiedDiceValues =
          data?.diceValue?.map((player) => ({
            ...player,
            isDiceRolling: false,
          })) ?? [];
        setAllDiceValues(modifiedDiceValues);

        // Success - no banner needed for normal navigation
      }
    } catch (error) {
      console.error("Error fetching game state:", error);
      showBannerMessage(
        error.response?.data?.message || "Failed to fetch board data",
        3000
      );
    } finally {
      setLoading(false);
    }
  };

  // Initial load - fetch first board
  useEffect(() => {
    if (user?.adminId) {
      fetchGameState(user.adminId);
    }
  }, [user]);

  // Socket setup - create socket connection
  useEffect(() => {
    const s = io(BASE_URL, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 20000,
    });
    socketRef.current = s;

    return () => {
      s.disconnect();
    };
  }, []);

  // Socket event handlers - join room when boardId changes
  useEffect(() => {
    const s = socketRef.current;
    if (!s || !boardId) return;

    // Join the board room as a spectator
    const joinRoom = () => {
      s.emit("joinRoom", { boardId, isSpectator: true });
      console.log("[OtherGameBoard] Joined room as spectator:", boardId);
    };

    // Helper to derive team dice from all player dice
    const deriveTeamDice = (allPlayersDice) => {
      if (!allPlayersDice || !Array.isArray(allPlayersDice)) return [];
      const teamMap = new Map();
      for (const d of allPlayersDice) {
        const teamId = d.teamId || d.playerId;
        if (!teamMap.has(teamId) || (d.rolledAt && (!teamMap.get(teamId).rolledAt || new Date(d.rolledAt) > new Date(teamMap.get(teamId).rolledAt)))) {
          teamMap.set(teamId, { ...d, teamId });
        }
      }
      return Array.from(teamMap.values());
    };

    // Event handlers
    const onConnect = () => {
      console.log("[OtherGameBoard] Socket connected:", s.id);
      joinRoom();
    };

    const onPlayerStartedRolling = ({ boardId: eventBoardId, playerId }) => {
      if (eventBoardId !== boardIdRef.current) return;
      console.log("[OtherGameBoard] Player started rolling:", playerId);
      setRollingPlayerId((prev) => [...prev, playerId]);
      
      // Clear rolling state after animation
      setTimeout(() => {
        setRollingPlayerId((prev) => prev.filter((id) => id !== playerId));
      }, 1500);
    };

    const onDiceRolled = (data) => {
      if (data.boardId !== boardIdRef.current) return;
      console.log("[OtherGameBoard] Dice rolled:", data);

      // Update allDiceValues
      const updatedDice = deriveTeamDice(data.allPlayersDice || []);
      setAllDiceValues(updatedDice);

      // Update playerStats if provided
      if (data.updatedPlayers && data.updatedPlayers.length > 0) {
        setPlayerStats((prev) => {
          const map = new Map(prev.map((p) => [p.playerId, p]));
          for (const u of data.updatedPlayers) {
            const existing = map.get(u.playerId) || {};
            map.set(u.playerId, { ...existing, ...u });
          }
          return Array.from(map.values());
        });
      }

      // Clear rolling state
      if (data.playerId) {
        setRollingPlayerId((prev) => prev.filter((id) => id !== data.playerId));
      }
    };

    const onDiceCleared = (data) => {
      if (data.boardId !== boardIdRef.current) return;
      console.log("[OtherGameBoard] Dice cleared:", data);
      const updatedDice = deriveTeamDice(data.allPlayersDice || []);
      setAllDiceValues(updatedDice);
    };

    const onPawnMoved = (data) => {
      console.log("[OtherGameBoard] Pawn moved:", data);
      const payload = data?.data;
      if (!payload) return;

      const {
        updatedPawns = [],
        updatedPlayers = [],
        updatedDice = [],
      } = payload;

      // Update pawns
      if (updatedPawns.length > 0) {
        setPawns((prev) => {
          const map = new Map(prev.map((p) => [p.id, p]));
          for (const u of updatedPawns) {
            const existing = map.get(u.id) || {};
            map.set(u.id, { ...existing, ...u });
          }
          return Array.from(map.values());
        });
      }

      // Update playerStats
      if (updatedPlayers.length > 0) {
        setPlayerStats((prev) => {
          const map = new Map(prev.map((p) => [p.playerId, p]));
          for (const u of updatedPlayers) {
            const existing = map.get(u.playerId) || {};
            map.set(u.playerId, { ...existing, ...u });
          }
          return Array.from(map.values());
        });
      }

      // Update dice
      if (updatedDice.length > 0) {
        const newDice = deriveTeamDice(updatedDice);
        setAllDiceValues(newDice);
      }
    };

    const onPlayerJoined = (data) => {
      if (data.boardId !== boardIdRef.current) return;
      console.log("[OtherGameBoard] Player joined:", data);
    };

    const onPlayerLeft = (data) => {
      if (data.boardId !== boardIdRef.current) return;
      console.log("[OtherGameBoard] Player left:", data);
    };

    const onActivePlayerJoined = (data) => {
      if (data.boardId !== boardIdRef.current) return;
      console.log("[OtherGameBoard] Active player joined:", data);
      
      // Update playerStats with new active player info
      if (data.flmId) {
        setPlayerStats((prev) =>
          prev.map((p) => {
            if (p.playerId === data.flmId) {
              return {
                ...p,
                activePlayerId: data.playerId,
                activePlayerName: data.playerName,
                activePlayerRole: data.playerRole,
              };
            }
            return p;
          })
        );
      }
    };

    const onActivePlayerLeft = (data) => {
      if (data.boardId !== boardIdRef.current) return;
      console.log("[OtherGameBoard] Active player left:", data);
      
      // Update playerStats to clear active player info
      if (data.flmId) {
        setPlayerStats((prev) =>
          prev.map((p) => {
            if (p.playerId === data.flmId) {
              return {
                ...p,
                activePlayerId: null,
                activePlayerName: null,
                activePlayerRole: null,
              };
            }
            return p;
          })
        );
      }
    };

    // Register event listeners
    s.on("connect", onConnect);
    s.on("playerStartedRolling", onPlayerStartedRolling);
    s.on("diceRolled", onDiceRolled);
    s.on("diceCleared", onDiceCleared);
    s.on("pawnMoved", onPawnMoved);
    s.on("playerJoined", onPlayerJoined);
    s.on("playerLeft", onPlayerLeft);
    s.on("activePlayerJoined", onActivePlayerJoined);
    s.on("activePlayerLeft", onActivePlayerLeft);

    // Join room if already connected
    if (s.connected) {
      joinRoom();
    }

    // Cleanup
    return () => {
      s.off("connect", onConnect);
      s.off("playerStartedRolling", onPlayerStartedRolling);
      s.off("diceRolled", onDiceRolled);
      s.off("diceCleared", onDiceCleared);
      s.off("pawnMoved", onPawnMoved);
      s.off("playerJoined", onPlayerJoined);
      s.off("playerLeft", onPlayerLeft);
      s.off("activePlayerJoined", onActivePlayerJoined);
      s.off("activePlayerLeft", onActivePlayerLeft);
      
      // Leave the room when navigating away
      s.emit("leaveRoom", { boardId });
    };
  }, [boardId]);

  // Navigation handlers
  // const handleNext = () => {
  //   if (hasNext && !loading && user?.adminId && boardId) {
  //     fetchGameState(user.adminId, "next", boardId);
  //   }
  // };
  const handleNext = () => {
  if (!loading && user?.adminId && boardId) {
    fetchGameState(user.adminId, "next", boardId);
  }
};


  // const handlePrevious = () => {
  //   if (hasPrevious && !loading && user?.adminId && boardId) {
  //     fetchGameState(user.adminId, "previous", boardId);
  //   }
  // };
const handlePrevious = () => {
  if (!loading && user?.adminId && boardId) {
    fetchGameState(user.adminId, "previous", boardId);
  }
};


  const handleRefresh = () => {
    if (!loading && user?.adminId && boardId) {
      fetchGameState(user.adminId, "current", boardId);
    }
  };

  // Swipe handlers
  const swipeHandlers = useSwipeable({
    onSwipedLeft: handleNext,
    onSwipedRight: handlePrevious,
    preventScrollOnSwipe: true,
    trackTouch: true,
  });

  // Group pawns by player
  const pawnsGroupedByPlayer = useMemo(() => {
    const temp = {};

    for (const p of pawns || []) {
      const playerId = p.playerId;
      if (!playerId) continue;

      const pawnObj = {
        id: p.id,
        color: p.color,
        type: p.type,
        currentPosition: p.currentPosition,
        prevPosition: p.prevPosition,
        isSafe: p.isSafe,
        moves: p.moves,
        kills: p.kills,
        hasHeart: p.hasHeart,
      };

      if (!temp[playerId]) {
        temp[playerId] = {
          color: p.color || null,
          pawns: [pawnObj],
        };
      } else {
        temp[playerId].pawns.push(pawnObj);
        if (!temp[playerId].color && p.color) {
          temp[playerId].color = p.color;
        }
      }
    }

    // Create ordered object following color sequence
    const colorOrder = ["blue", "red", "green", "yellow"];
    const ordered = {};

    const sortedPlayerIds = Object.keys(temp).sort((a, b) => {
      const colorA = (temp[a].color || "").toLowerCase();
      const colorB = (temp[b].color || "").toLowerCase();

      const indexA = colorOrder.indexOf(colorA);
      const indexB = colorOrder.indexOf(colorB);

      const posA = indexA === -1 ? 999 : indexA;
      const posB = indexB === -1 ? 999 : indexB;

      return posA - posB;
    });

    for (const playerId of sortedPlayerIds) {
      ordered[playerId] = temp[playerId];
    }

    return ordered;
  }, [pawns]);

  // Sort player stats
  const order = ["red", "green", "blue", "yellow"];
  const sortedPlayersStats = useMemo(() => {
    return [...playerStats].sort((a, b) => {
      const colorA = pawnsGroupedByPlayer[a.playerId]?.color || "";
      const colorB = pawnsGroupedByPlayer[b.playerId]?.color || "";
      return order.indexOf(colorA) - order.indexOf(colorB);
    });
  }, [playerStats, pawnsGroupedByPlayer]);

  const convertToIST = (dateString) => {
    if (!dateString) return "";

    return new Date(dateString).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="flex flex-col h-full gap-2 items-center justify-between mb-1">
      {/* Banner Container - Sticky below tabs to prevent UI movement */}
      <div className="w-full h-0 relative">
        {bannerMessage && (
          <div
            className={`sticky top-[48px] left-0 right-0 bg-amber-500 text-amber-950 px-3 py-1 rounded-lg shadow-md flex items-center justify-between gap-2 transition-all duration-300 ease-in-out z-30 ${
              bannerVisible && !bannerExiting
                ? "translate-x-0 opacity-100"
                : bannerExiting
                ? "translate-x-full opacity-0"
                : "-translate-x-full opacity-0"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="text-sm">🎲</span>
              <span className="text-xs font-medium">{bannerMessage}</span>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Controls */}
      <div className="w-full px-3 py-0 bg-black shadow-md sticky top-0 z-30">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          {/* Previous Button */}
          <button
            onClick={handlePrevious}
            disabled={loading}
            className={`p-2 rounded-full transition-all ${
              hasPrevious && !loading
                ? "bg-blue-500 text-white hover:bg-blue-600 active:scale-95"
                : "bg-blue-500 text-white hover:bg-blue-600 active:scale-95"
            }`}
            aria-label="Previous board"
          >
            <IoChevronBack size={20} />
          </button>

          {/* Board Info */}
          <div className="flex items-center gap-2 justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-white block">
                Board - <span className="px-1 rounded">{boardId}</span>
              </span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded ${
                  boardStatus === "active"
                    ? "bg-green-100 text-green-700"
                    : boardStatus === "finished"
                    ? "bg-blue-100 text-blue-700"
                    : "bg-gray-100 text-gray-700"
                }`}
              >
                {boardStatus?.toUpperCase() || "UNKNOWN"}
              </span>
            </div>

            {/* Refresh Button */}
            <button
              onClick={handleRefresh}
              disabled={loading}
              className={`p-1.5 rounded-full transition-all ${
                loading
                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200 active:scale-95"
              }`}
              aria-label="Refresh board"
            >
              <IoRefresh size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          {/* Next Button */}
          <button
            onClick={handleNext}
            disabled={loading}
            className={`p-2 rounded-full transition-all ${
              hasNext && !loading
                ? "bg-blue-500 text-white hover:bg-blue-600 active:scale-95"
                : "bg-blue-500 text-white hover:bg-blue-600 active:scale-95"
            }`}
            aria-label="Next board"
          >
            <IoChevronForward size={20} />
          </button>
        </div>
      </div>

      {/* Loading Overlay */}
      {loading && (
        <div className="fixed inset-0 bg-black/40 bg-opacity-30 flex items-center justify-center z-2000">
          <div className="bg-black p-6 rounded-lg shadow-xl">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
            <p className="mt-4 text-gray-700 font-semibold">Loading board...</p>
          </div>
        </div>
      )}
      <div
        className="flex flex-col h-full gap-3 items-center justify-between mb-2 bg-black w-full"
        {...swipeHandlers}
      >
        {/* Player Stats Cards */}
        <div className="w-full py-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {sortedPlayersStats?.map((player, idx) => {
              const hasWon =
                player.winPosition !== null && player.winPosition !== undefined;

              return (
                <div
                  key={player.playerId}
                  className={`relative rounded-lg p-2 shadow-md bg-linear-to-r from-[#bbbbbc] to-[#ffffff] 
                    ${
                      hasWon
                        ? "border-4 border-yellow-400 bg-yellow-50"
                        : "border-3 border-gray-300"
                    }
                  `}
                >
                  {/* Winner Crown and Position */}
                  {hasWon && (
                    <div className="absolute -top-2 -right-2 z-10 flex items-center gap-1 bg-yellow-400 border-2 border-white rounded-full px-2 py-1 shadow-lg">
                      <FaCrown className="text-yellow-600" size={14} />
                      <span className="text-xs font-bold text-yellow-800">
                        #{player.winPosition}
                      </span>
                    </div>
                  )}

                  {/* Rank Badge */}
                  <div className="absolute -top-2 right-1/2 translate-x-1/2 z-10">
                    <span className="bg-yellow-500 border-2 border-yellow-600 w-4 h-4 text-[10px] text-yellow-700 rounded-full flex items-center justify-center">
                      {player.rank}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 w-full justify-between border-b border-gray-500">
                    <span className="text-[10px] font-semibold text-gray-600 w-16 leading-tight break-words">
                      {player.teamName || formatPlayerName(player.playerName)}
                    </span>

                    {/* <span className="font-bold text-xs flex items-center truncate w-fit rounded">
                      <img
                        src="/gameAssets/heart.png"
                        alt="hearts"
                        width={18}
                        height={18}
                      />
                      {player.hearts}
                    </span> */}
                     <span className="font-bold text-xs flex items-center">
                      <img
                        src="/gameAssets/move-gain.png"
                        alt="gain"
                        width={18}
                        height={18}
                      />
                      {player.moves + (player.movesLost || 0)}
                    </span>
                    <span className="font-bold text-xs flex items-center">
                      <img
                        src="/gameAssets/moves.png"
                        alt="moves"
                        width={18}
                        height={18}
                      />
                      {player.moves}
                    </span>
                  </div>

                  {/* Stats in single row */}
                  <div className="flex justify-between items-center text-xs gap-1">
                    <span className="font-semibold flex items-center">
                      <img
                        src="/gameAssets/kill.png"
                        alt="kill"
                        width={18}
                        height={18}
                      />
                      {player.kills}
                    </span>
                   
                    <span className="font-bold text-xs flex items-center truncate w-fit rounded">
                      <img
                        src="/gameAssets/heart.png"
                        alt="hearts"
                        width={18}
                        height={18}
                      />
                      {player.hearts}
                    </span>
                    <span className="font-semibold flex items-center">
                      <img
                        src="/gameAssets/move-loss.png"
                        alt="loss"
                        width={18}
                        height={18}
                      />
                      {player.movesLost || 0}
                    </span>
                    <span className="font-semibold flex items-center">
                      <img
                        src={`/gameAssets/dice-${order[idx]}.png`}
                        alt="dice"
                        width={18}
                        height={18}
                      />
                      {player.currentDiceRollBalance ?? 0}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Board Section with Player Info Bars */}
        <div className="w-full">
          {/* Top Player Info Bars */}
          <div className="flex justify-between items-end gap-1">
            {sortedPlayersStats.slice(0, 2).map((player, idx) => {
              // Find dice by teamId (FLM ID)
              const dice = allDiceValues?.find(
                (d) =>
                  (d.playerId === player?.playerId ||
                    d.teamId === player?.playerId) &&
                  d.diceValue != null
              );
              const position = idx === 0 ? "topLeft" : "topRight";

              return (
                <div
                  key={player.playerId}
                  className={`relative flex-1 text-xs px-1 py-1 rounded-t flex items-center gap-1 justify-between bg-linear-to-r from-[#bbbbbc] to-[#ffffff] text-black`}
                >
                  {idx === 1 && (
                    <div className="flex flex-col text-[8px] text-gray-600 font-bold border-r pr-0.5">
                      <span className="whitespace-nowrap">
                        {formatTimeToParts(player.lastMovedAt)[0]}
                      </span>
                      <span className="whitespace-nowrap">
                        {formatTimeToParts(player.lastMovedAt)[1]}
                      </span>
                      <span className="whitespace-nowrap">
                        {formatTimeToParts(player.lastMovedAt)[2]}
                      </span>
                    </div>
                  )}
                  {idx === 0 && (
                    <img
                      src="/profile.jpg"
                      alt=""
                      width={30}
                      height={30}
                      className="rounded-full"
                    />
                  )}
                  {idx === 1 && (
                    <DiceForOther
                      diceValue={dice?.diceValue}
                      position={position}
                      playerStartedRolling={rollingPlayerId.includes(player.playerId)}
                    />
                  )}
                  {player.teamName ? (
                    <div className="flex flex-col">
                      <span>{player.teamName.split(" ")[0]}</span>
                      <span>{player.teamName.split(" ")[1]}</span>
                    </div>
                  ) : (
                    formatPlayerName(player.playerName)
                  )}
                  {idx === 0 && (
                    <DiceForOther
                      diceValue={dice?.diceValue}
                      position={position}
                      playerStartedRolling={rollingPlayerId.includes(player.playerId)}
                    />
                  )}
                  {idx === 0 && (
                    <div className="flex flex-col text-[8px] text-gray-600 font-bold border-l pl-0.5">
                      <span className="whitespace-nowrap">
                        {formatTimeToParts(player.lastMovedAt)[0]}
                      </span>
                      <span className="whitespace-nowrap">
                        {formatTimeToParts(player.lastMovedAt)[1]}
                      </span>
                      <span className="whitespace-nowrap">
                        {formatTimeToParts(player.lastMovedAt)[2]}
                      </span>
                    </div>
                  )}
                  {idx === 1 && (
                    <img
                      src="/profile.jpg"
                      alt=""
                      width={30}
                      height={30}
                      className="rounded-full"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Board Grid */}
          <BoardGrid
            pawnsGroupedByPlayer={pawnsGroupedByPlayer}
            allDiceValues={allDiceValues}
            players={sortedPlayersStats}
          />

          {/* Bottom Player Info Bars */}
          <div className="flex justify-between items-start gap-1">
            {sortedPlayersStats.slice(2, 3).map((player) => {
              const dice = allDiceValues?.find(
                (d) =>
                  (d.playerId === player?.playerId ||
                    d.teamId === player?.playerId) &&
                  d.diceValue != null
              );
              const position = "bottomLeft";

              return (
                <div
                  key={player.playerId}
                  className={`relative flex-1 text-xs px-1 py-1 rounded-b flex items-center justify-between gap-1 bg-linear-to-r from-[#bbbbbc] to-[#ffffff] text-black`}
                >
                  <img
                    src="/profile.jpg"
                    alt=""
                    width={30}
                    height={30}
                    className="rounded-full"
                  />
                  {player.teamName ? (
                    <div className="flex flex-col">
                      <span>{player.teamName.split(" ")[0]}</span>
                      <span>{player.teamName.split(" ")[1]}</span>
                    </div>
                  ) : (
                    formatPlayerName(player.playerName)
                  )}
                  <DiceForOther
                    diceValue={dice?.diceValue}
                    position={position}
                    playerStartedRolling={rollingPlayerId.includes(player.playerId)}
                  />
                  <div className="flex flex-col text-[8px] text-gray-600 font-bold border-l pl-0.5">
                    <span className="whitespace-nowrap">
                      {formatTimeToParts(player.lastMovedAt)[0]}
                    </span>
                    <span className="whitespace-nowrap">
                      {formatTimeToParts(player.lastMovedAt)[1]}
                    </span>
                    <span className="whitespace-nowrap">
                      {formatTimeToParts(player.lastMovedAt)[2]}
                    </span>
                  </div>
                </div>
              );
            })}

            {sortedPlayersStats.slice(3, 4).map((player) => {
              const dice = allDiceValues?.find(
                (d) =>
                  (d.playerId === player?.playerId ||
                    d.teamId === player?.playerId) &&
                  d.diceValue != null
              );
              const position = "bottomRight";

              return (
                <div
                  key={player.playerId}
                  className={`relative flex-1 text-xs px-1 py-1 rounded-b flex items-center justify-between gap-1 bg-linear-to-r from-[#bbbbbc] to-[#ffffff] text-black`}
                >
                  <div className="flex flex-col text-[8px] text-gray-600 font-bold border-r pr-0.5">
                    <span className="whitespace-nowrap">
                      {formatTimeToParts(player.lastMovedAt)[0]}
                    </span>
                    <span className="whitespace-nowrap">
                      {formatTimeToParts(player.lastMovedAt)[1]}
                    </span>
                    <span className="whitespace-nowrap">
                      {formatTimeToParts(player.lastMovedAt)[2]}
                    </span>
                  </div>
                  <DiceForOther
                    diceValue={dice?.diceValue}
                    position={position}
                    playerStartedRolling={rollingPlayerId.includes(player.playerId)}
                  />
                  {player.teamName ? (
                    <div className="flex flex-col">
                      <span>{player.teamName.split(" ")[0]}</span>
                      <span>{player.teamName.split(" ")[1]}</span>
                    </div>
                  ) : (
                    formatPlayerName(player.playerName)
                  )}
                  <img
                    src="/profile.jpg"
                    alt=""
                    width={30}
                    height={30}
                    className="rounded-full"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Board Time Info */}
        {(startTime || endTime) && (
          <div className="w-full p-4 bg-black shadow-md">
            <div className="max-w-7xl mx-auto text-sm text-white ">
              {startTime && <p>Start Date: {convertToIST(startTime)}</p>}
              {endTime && <p>End Date: {convertToIST(endTime)}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OtherGameBoard;
