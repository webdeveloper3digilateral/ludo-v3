import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import BoardGrid from "../components/otherGameBoard/BoardGrid";
import axios from "axios";
import toast from "react-hot-toast";
import { FaCrown } from "react-icons/fa";
import { useSwipeable } from "react-swipeable";
import { IoChevronBack, IoChevronForward, IoRefresh } from "react-icons/io5";
import { MdLocationOff } from "react-icons/md";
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
        className="flex flex-col h-full gap-10 items-center justify-between mb-2 bg-black"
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
                        : "bg-white border border-gray-200"
                    }
                  `}
                >
                  {/* Winner Crown and Position */}
                  {hasWon && (
                    <div className="absolute -top-2 -right-2 z-20 flex items-center gap-1 bg-yellow-400 border-2 border-white rounded-full px-2 py-1 shadow-lg">
                      <FaCrown className="text-yellow-600" size={14} />
                      <span className="text-xs font-bold text-yellow-800">
                        #{player.winPosition}
                      </span>
                    </div>
                  )}

                  {/* ID and Name in same row */}
                  {/* <div className="flex items-center gap-1 mb-2 pb-1 border-b border-gray-300">
                    <span className="font-bold text-xs truncate flex-1" title={player.playerName}>
                      {player.playerName}
                    </span>
                    <span className="font-bold text-xs truncate px-1 bg-black/10 w-fit rounded" title={player.playerId}>
                      {player.playerId.slice(0, 6)}
                    </span>
                    <span className="font-semibold flex items-center gap-1">
                      <img src="/icons/home.png" alt="home" width={15} height={13} />
                      {player.home}
                    </span>
                  </div> */}
                  <div className="flex items-center gap-1 border-b border-gray-300">
                    {/* Marquee name */}
                    <div className="relative overflow-hidden flex-1">
                      <span
                        className="block font-bold text-xs text-w whitespace-nowrap animate-marquee"
                        title={player.playerName}
                      >
                        {player.playerName}
                      </span>
                    </div>

                    {/* Player ID */}
                    <span
                      className="font-bold text-xs truncate px-1 bg-black/10 w-fit rounded"
                      title={player.playerId}
                    >
                      {player.playerId.slice(0, 6)}
                    </span>

                    {/* Home */}
                    <span className="font-semibold flex items-center gap-1 whitespace-nowrap">
                      <img
                        src="/icons/home.png"
                        alt="home"
                        width={15}
                        height={13}
                      />
                      {player.home}
                    </span>
                  </div>

                  {/* Stats in single row */}
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold flex items-center gap-1">
                      <img
                        src="/gameAssets/kill.png"
                        alt="kill"
                        width={18}
                        height={18}
                      />
                      {player.kills}
                    </span>
                    <span className="font-semibold flex items-center gap-1">
                      <img
                        src="/gameAssets/heart.png"
                        alt="hearts"
                        width={18}
                        height={18}
                      />
                      {player.hearts}
                    </span>
                    <span className="font-semibold flex items-center gap-1">
                      <img
                        src="/gameAssets/moves.png"
                        alt="moves"
                        width={18}
                        height={18}
                      />
                      {player.moves}
                    </span>
                    <span className="font-semibold flex items-center gap-1">
                      <img
                        src={`/gameAssets/dice-${order[idx]}.png`}
                        alt="dice"
                        width={18}
                        height={18}
                      />
                      {player.currentDiceRollBalance}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Board Grid */}
        <div className="w-full">
          <BoardGrid
            pawnsGroupedByPlayer={pawnsGroupedByPlayer}
            allDiceValues={allDiceValues}
            players={sortedPlayersStats}
          />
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
