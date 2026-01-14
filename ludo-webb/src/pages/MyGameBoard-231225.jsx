import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import BoardGrid from "../components/myGameBoard/BoardGrid";
import Dice from "../components/myGameBoard/Dice3D";
import DiceForOther from "../components/myGameBoard/Dice3DForOther";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import { getMyColor, transformGroupedPlayers } from "../utils/gameView";
import { shouldAutoClearDice } from "../utils/shouldAutoClearDice";
import { FaCrown } from "react-icons/fa";
import { formatPlayerName } from "../utils/formatPlayerName";
import { formatTimeToParts } from "../utils/formatTimeToParts";
import { FaComments } from "react-icons/fa";
import TeamChat from "../components/myGameBoard/TeamChat";
import { useGameNavigation } from "../utils/GameNavigationContext";
 
const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.12:4500";
const GameBoard = ({ setGameState }) => {
  const { setIsInGame, setHandleLeave } = useGameNavigation();
  const [pawns, setPawns] = useState([]);
  const [diceValue, setDiceValue] = useState(null);
  const [user, setUser] = useState(null);
  const [playerStats, setPlayerStats] = useState([]);
  const [boardId, setBoardId] = useState(null);
  const [onlinePlayers, setOnlinePlayers] = useState([]);
  const [allDiceValues, setAllDiceValues] = useState([]);
  const [animatingPawn, setAnimatingPawn] = useState(null);
  const [rollingPlayerId, setRollingPlayerId] = useState([]);
  const [loading, setLoading] = useState(true);
  const [turnState, setTurnState] = useState({});
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(null);
  const animationsRef = useRef(new Map());
  const pendingAnimationsRef = useRef(new Map());
  const socketRef = useRef(null);
  const [showChat, setShowChat] = useState(false);
  const [buttonPos, setButtonPos] = useState({ x: null, y: null });
  const dragRef = useRef({
    isDragging: false,
    hasMoved: false,
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0,
    rafId: null, // ✅ Add this for requestAnimationFrame ID
  });
 
 

  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const shouldBlockRef = useRef(true);

  // Board time info state
  const [startTime, setStartTime] = useState(null);
  const [endTime, setEndTime] = useState(null);

  // Active player / View-only mode state
  const [isViewOnly, setIsViewOnly] = useState(false);
  const [activePlayerInfo, setActivePlayerInfo] = useState(null);
  const [noActivePlayer, setNoActivePlayer] = useState(false); // Track if no active player for user's team
  const [teamActivePlayer, setTeamActivePlayer] = useState(null); // Track active player for user's team
  const [loggedInMrStats, setLoggedInMrStats] = useState(null); // Logged-in MR's stats (moves on board, dice balance)
  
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

  // ===== CREATE REFS FOR STATE VALUES =====
  // These refs will always hold the latest state values
  const onlinePlayersRef = useRef([]);
  const pawnsRef = useRef(pawns);
  const userRef = useRef(user);
  const boardIdRef = useRef(boardId);
  const playerStatsRef = useRef(playerStats);
  const animatingPawnRef = useRef(animatingPawn);
  const skipRollEmitRef = useRef(false);
  const lastRolledRef = useRef(null);
  const moveInFlightRef = useRef({
    locked: false,
    pawnId: null,
    timeoutId: null,
  });
  const boardPlayerIdRef = useRef(null);


  //shivvaaaam

    const handleDragStart = (e) => {
    if (e.type === "mousedown") {
      e.preventDefault();
    }
    e.stopPropagation();
 
    const clientX = e.type === "touchstart" ? e.touches[0].clientX : e.clientX;
    const clientY = e.type === "touchstart" ? e.touches[0].clientY : e.clientY;
    const rect = e.currentTarget.getBoundingClientRect();
 
    dragRef.current = {
      isDragging: true,
      hasMoved: false,
      startX: clientX,
      startY: clientY,
      initialX: rect.left,
      initialY: rect.top,
    };
 
    // ✅ Use passive: false only for touchmove
    window.addEventListener("mousemove", handleDragMove);
    window.addEventListener("mouseup", handleDragEnd);
    window.addEventListener("touchmove", handleDragMove, { passive: false });
    window.addEventListener("touchend", handleDragEnd);
  };
 
  // ✅ Use requestAnimationFrame for smooth 60fps updates
  const handleDragMove = (e) => {
    if (!dragRef.current.isDragging) return;
 
    const clientX = e.type === "touchmove" ? e.touches[0].clientX : e.clientX;
    const clientY = e.type === "touchmove" ? e.touches[0].clientY : e.clientY;
    const deltaX = clientX - dragRef.current.startX;
    const deltaY = clientY - dragRef.current.startY;
 
    if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) {
      dragRef.current.hasMoved = true;
    }
 
    if (dragRef.current.hasMoved) {
      // ✅ Prevent default only after movement started
      if (e.cancelable) {
        e.preventDefault();
      }
 
      // ✅ Use RAF for smooth updates
      if (!dragRef.current.rafId) {
        dragRef.current.rafId = requestAnimationFrame(() => {
          const newX = dragRef.current.initialX + deltaX;
          const newY = dragRef.current.initialY + deltaY;
          const maxX = window.innerWidth - 70;
          const maxY = window.innerHeight - 70;
 
          setButtonPos({
            x: Math.max(0, Math.min(newX, maxX)),
            y: Math.max(0, Math.min(newY, maxY)),
          });
 
          dragRef.current.rafId = null;
        });
      }
 
      // ✅ Update initial position for next frame
      dragRef.current.initialX = dragRef.current.initialX + deltaX;
      dragRef.current.initialY = dragRef.current.initialY + deltaY;
      dragRef.current.startX = clientX;
      dragRef.current.startY = clientY;
    }
  };
 
  const handleDragEnd = () => {
    if (!dragRef.current.isDragging) return;
 
    // ✅ Cancel pending RAF
    if (dragRef.current.rafId) {
      cancelAnimationFrame(dragRef.current.rafId);
      dragRef.current.rafId = null;
    }
 
    window.removeEventListener("mousemove", handleDragMove);
    window.removeEventListener("mouseup", handleDragEnd);
    window.removeEventListener("touchmove", handleDragMove);
    window.removeEventListener("touchend", handleDragEnd);
 
    // Only open chat if NOT dragged
    if (!dragRef.current.hasMoved) {
      setShowChat(true);
    }
 
    dragRef.current.isDragging = false;
    dragRef.current.hasMoved = false;
  };
 
  const getButtonStyle = () => {
    if (buttonPos.x !== null && buttonPos.y !== null) {
      return {
        position: "fixed",
        left: `${buttonPos.x}px`,
        top: `${buttonPos.y}px`,
        bottom: "auto",
        right: "auto",
        // ✅ Hardware acceleration
        transform: "translateZ(0)",
        willChange: dragRef.current.isDragging ? "left, top" : "auto",
      };
    }
    return {};
  };
 

  const boardPlayerId = useMemo(() => {
    if (!user) return null;
    return user?.role === "FLM" ? user?.id : user?.flmId;
  }, [user]);

  // helper: map per-actor dice to team-level for display (teamId = flmId)
  const deriveTeamDice = useCallback((diceList = []) => {
    const byTeam = new Map();
    diceList.forEach((d) => {
      // Use teamId if available (from backend), otherwise try to find it from playerStats
      let teamId = d.teamId;
      
      if (!teamId) {
        // Try to find team by matching activePlayerId (MR ID) with playerStats
        const teamPlayer = playerStatsRef.current.find((p) => p.activePlayerId === d.playerId);
        if (teamPlayer) {
          teamId = teamPlayer.playerId; // playerId in playerStats is the FLM ID (team ID)
        } else {
          // Fallback: if playerId is already an FLM ID (shouldn't happen but handle it)
          teamId = d.playerId;
        }
      }
      
      // Only process dice that have a valid teamId and diceValue
      if (!teamId) return;
      
      const ts = d.rolledAt ? new Date(d.rolledAt).getTime() : 0;
      const prev = byTeam.get(teamId);
      const prevTs = prev?.rolledAt ? new Date(prev.rolledAt).getTime() : -1;
      
      // Keep the most recent dice roll for each team
      if (!prev || ts >= prevTs) {
        byTeam.set(teamId, { ...d, teamId, playerId: teamId }); // Set playerId to teamId for easier lookup
      }
    });
    return Array.from(byTeam.values());
  }, []);

  useEffect(() => {
    boardPlayerIdRef.current = boardPlayerId;
  }, [boardPlayerId]);

  useEffect(() => {
    // Handle browser back/forward buttons
    const handlePopState = (e) => {
      if (shouldBlockRef.current) {
        e.preventDefault();
        window.history.pushState(null, null, window.location.pathname);
        setShowLeaveModal(true);
      }
    };

    // Handle tab close or refresh
    const handleBeforeUnload = (e) => {
      if (shouldBlockRef.current) {
        e.preventDefault();
        e.returnValue = ""; // Required for Chrome
        return ""; // For older browsers
      }
    };

    // Push initial state
    window.history.pushState(null, null, window.location.pathname);

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  // Handle modal actions
  const handleStay = () => {
    setShowLeaveModal(false);
    window.history.pushState(null, null, window.location.pathname);
  };

  const handleLeave = () => {
    shouldBlockRef.current = false;
    setShowLeaveModal(false);

    // Emit playerLeft to update endTime if endTime IS NULL
    if (socketRef.current && boardId && user) {
      socketRef.current.emit("playerLeft", {
        boardId,
        playerId: boardPlayerIdRef.current,
        userId: user?.id,
      });
    }

    // Emit socket disconnect or cleanup
    socketRef.current?.emit("leaveGame", {
      boardId,
      playerId: boardPlayerIdRef.current,
    });

    // Navigate away
    window.history.back();
  };

  // Handle leave for tab switch (emits events but doesn't navigate)
  const handleLeaveForTabSwitch = useCallback(() => {
    shouldBlockRef.current = false;

    // Emit playerLeft to update endTime if endTime IS NULL
    if (socketRef.current && boardIdRef.current && userRef.current) {
      socketRef.current.emit("playerLeft", {
        boardId: boardIdRef.current,
        playerId: boardPlayerIdRef.current,
        userId: userRef.current?.id,
      });
    }

    // Emit socket disconnect or cleanup
    socketRef.current?.emit("leaveGame", {
      boardId: boardIdRef.current,
      playerId: boardPlayerIdRef.current,
    });
  }, []);

  // Communicate game state to parent (Play.jsx) for tab switching
  useEffect(() => {
    // User is "in game" if they are the active player (not view-only and not awaiting)
    const isInGameNow = !isViewOnly && !noActivePlayer && !loading && boardId;
    
    // Update local state callback (for Play.jsx internal tabs)
    if (setGameState) {
      setGameState(isInGameNow, handleLeaveForTabSwitch);
    }
    
    // Update global context (for bottom tabs navigation)
    setIsInGame(isInGameNow);
    setHandleLeave(handleLeaveForTabSwitch);
  }, [setGameState, isViewOnly, noActivePlayer, loading, boardId, handleLeaveForTabSwitch, setIsInGame, setHandleLeave]);

  // ===== SYNC REFS WITH STATE =====
  // Every time state changes, update the corresponding ref
  useEffect(() => {
    onlinePlayersRef.current = onlinePlayers;
  }, [onlinePlayers]);

  useEffect(() => {
    pawnsRef.current = pawns;
  }, [pawns]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    boardIdRef.current = boardId;
  }, [boardId]);

  useEffect(() => {
    playerStatsRef.current = playerStats;
  }, [playerStats]);

  useEffect(() => {
    animatingPawnRef.current = animatingPawn;
  }, [animatingPawn]);

  const myColor = useMemo(getMyColor, []);

  //shivam
    const myTeamId = useMemo(() => {
    // Debug logging
    // console.log("👤 User data:", user);
 
    // If user is MR, teamId is their flmId
    // If user is FLM, teamId is their own id
    const teamId = user?.flmId || user?.id;
 
    // console.log("🏆 My team ID:", teamId);
 
    return teamId;
  }, [user]);
 

  // 1) Load user and fetch initial board snapshot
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

  // Force view-only mode for non-MR users (FLM, SLM, TLM, Admin, etc.)
  useEffect(() => {
    if (user && user?.role !== "MR") {
      console.log('[MyGameBoard] Non-MR user detected, forcing view-only mode:', user?.role);
      setIsViewOnly(true);
      setNoActivePlayer(false);
      setActivePlayerInfo(null);
    }
  }, [user]);

  // ===== MOVEMENT HELPER FUNCTIONS AS REFS =====
  // These need to access latest state through refs
  const lockMove = (pawnId) => {
    moveInFlightRef.current.locked = true;
    moveInFlightRef.current.pawnId = pawnId;
    // console.log(`🔒 Locked for pawn ${pawnId}`);
  };

  const unlockMove = (reason = "", pawnId = null) => {
    if (moveInFlightRef.current.timeoutId) {
      clearTimeout(moveInFlightRef.current.timeoutId);
      moveInFlightRef.current.timeoutId = null;
    }

    if (moveInFlightRef.current.locked) {
      if (pawnId && moveInFlightRef.current.pawnId !== pawnId) {
        console.warn(
          `⚠️ Unlock mismatch: expected ${moveInFlightRef.current.pawnId}, got ${pawnId}`
        );
        return; // Don't unlock wrong pawn
      }

      moveInFlightRef.current.locked = false;
      moveInFlightRef.current.pawnId = null;
      // console.log(`🔓 Unlocked: ${reason}`);
    }
  };

  const AREAS = 4;
  const MAX_ID_PER_AREA = 18;

  const isCellId = (s) =>
    typeof s === "string" && /^cell-area-\d+-id-\d+$/.test(s);

  const parseCell = (cellStr, playerId) => {
    const m = isCellId(cellStr)
      ? cellStr.match(/^cell-area-(\d+)-id-(\d+)$/)
      : null;

    if (!m) return null;

    const area = Number(m[1]);
    const id = Number(m[2]);

    const areaToColor = { 1: "blue", 2: "red", 3: "green", 4: "yellow" };

    return {
      area,
      id,
      color: areaToColor[area] ?? null,
      playerId,
    };
  };

  const toCell = ({ area, id }) => {
    if (id === null) return "finished";
    return `cell-area-${area}-id-${id}`;
  };

  // Store stepForward in a ref so it can access latest playerStats
  const stepForwardRef = useRef();
  stepForwardRef.current = ({ area, id, color, playerId }) => {
    let nextId;
    // Use ref to get latest playerStats and user
    const currentPlayer = playerStatsRef.current?.find(
      (p) => p.playerId === playerId
    );
    if (id === 7 && !(color === currentPlayer?.color)) nextId = 13;
    else if (id === 12) nextId = null;
    else nextId = id + 1;

    let nextArea = area;
    if (nextId === null) {
      return { area, id: null, color, playerId };
    }
    if (nextId > MAX_ID_PER_AREA) {
      nextId = 1;
      nextArea = (area % AREAS) + 1;
    }
    return { area: nextArea, id: nextId, color, playerId };
  };

  const stepBackwardRef = useRef();
  stepBackwardRef.current = ({ area, id, color, playerId }) => {
    let nextId;
    // Use ref to get latest playerStats and user
    const currentPlayer = playerStatsRef.current?.find(
      (p) => p.playerId === playerId
    );
    if (id === 13 && !(color === currentPlayer?.color)) nextId = 7;
    else nextId = id - 1;

    let nextArea = area;

    // Handle wrapping backward across areas
    if (nextId < 1) {
      nextId = MAX_ID_PER_AREA;
      nextArea = area - 1;
      if (nextArea < 1) {
        nextArea = AREAS; // Wrap to area 4
      }
    }

    return { area: nextArea, id: nextId, color, playerId };
  };

  // Store getAnimationPath in a ref
  const getAnimationPathRef = useRef();
  getAnimationPathRef.current = (startCell, steps, playerId) => {
    const parsed = parseCell(startCell, playerId);
    if (!parsed) return [];

    const path = [startCell];
    let pos = parsed;

    if (steps > 0) {
      // Forward movement
      for (let s = 0; s < steps; s++) {
        pos = stepForwardRef.current(pos);
        path.push(toCell(pos));
        if (pos.id === null) break;
      }
    } else if (steps < 0) {
      // Backward movement
      for (let s = 0; s < Math.abs(steps); s++) {
        pos = stepBackwardRef.current(pos);
        path.push(toCell(pos));
        if (pos.id === null) break;
      }
    }

    return path;
  };

  // Animation function using refs
  const animatePawnMovementRef = useRef();
  animatePawnMovementRef.current = (pawnIdx, path, pawnId, callback) => {
    if (!path || path.length <= 1) {
      callback();
      return;
    }

    const startAnimation = (idx, animPath, id, cb) => {
      let stepIndex = 0;

      const intervalId = setInterval(() => {
        stepIndex++;

        if (stepIndex >= animPath.length) {
          clearInterval(intervalId);
          animationsRef.current.delete(id);
          setAnimatingPawn(null);

          // Run callback for this animation
          cb?.();

          // 🔁 After finishing this animation, check if there's another queued for this pawn
          const queue = pendingAnimationsRef.current.get(id);
          if (queue && queue.length > 0) {
            const next = queue.shift(); // { pawnIdx, path, pawnId, callback }
            if (queue.length === 0) {
              pendingAnimationsRef.current.delete(id);
            } else {
              pendingAnimationsRef.current.set(id, queue);
            }
            // Start the next animation in queue
            startAnimation(next.pawnIdx, next.path, next.pawnId, next.callback);
          }

          return;
        }

        setPawns((prev) => {
          const updated = [...prev];
          if (updated[idx]) {
            updated[idx] = {
              ...updated[idx],
              currentPosition: animPath[stepIndex],
            };
          }
          return updated;
        });
      }, 170);

      animationsRef.current.set(id, intervalId);
      setAnimatingPawn(id);
    };

    // If this pawn is already animating → queue this animation
    if (animationsRef.current.has(pawnId)) {
      const existingQueue = pendingAnimationsRef.current.get(pawnId) || [];
      existingQueue.push({ pawnIdx, path, pawnId, callback });
      pendingAnimationsRef.current.set(pawnId, existingQueue);

      // Optional debug:
      // console.log(`📥 Queued animation for pawn ${pawnId}. Queue length: ${existingQueue.length}`);
      return;
    }

    // Otherwise, start immediately
    startAnimation(pawnIdx, path, pawnId, callback);
  };

  // Cleanup animation on unmount
  useEffect(() => {
    return () => {
      animationsRef.current.forEach((intervalId) => {
        clearInterval(intervalId);
      });
      animationsRef.current.clear();
    };
  }, []);

  // 2) Create socket once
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

  // 3) Join the board room ONLY after we know boardId and socket is connected
  useEffect(() => {
    const s = socketRef.current;
    if (!s || !user) return;

    const join = () => {
      const payload = {
        playerId: boardPlayerIdRef.current,
        userId: user?.id, // Actual user id for active player checking
      };
      try {
        s.emit("joinGame", payload, (ack) => {
          // 🔹 1. Validate ACK existence
          if (!ack) {
            // toast.error("No response from server. Please try again.");
            showBannerMessage("No response from server. Please try again.", 3000);
            return;
          }
          // 🔹 2. Handle server error
          if (ack.ok === false) {

            // toast.error(ack.msg || "Failed to join board");
            showBannerMessage(ack.msg || "Failed to join board", 3000);
            console.error("JoinGame Error:", ack);
            return;
          }
          setTurnState(ack.turnState ?? {});

          // 🔹 3. Safe destructuring (moved up so we can use data below)
          const data = ack?.data ?? {};

          // 🔹 4. Handle active player status (view-only mode)
          const activeStatus = ack.activePlayerStatus ?? {};
          setIsViewOnly(activeStatus.isViewOnly ?? false);
          setActivePlayerInfo(activeStatus.activePlayer ?? null);
          
          // Check if there's an active player for user's team
          const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
          const userTeamPlayer = (data.players ?? []).find(p => p.playerId === userFlmId);
          
          if (userTeamPlayer) {
            const activePlayerId = userTeamPlayer.activePlayerId || userTeamPlayer.activePlayer?.id;
            const activePlayerName = userTeamPlayer.activePlayerName || userTeamPlayer.activePlayer?.name;
            const activePlayerRole = userTeamPlayer.activePlayerRole || userTeamPlayer.activePlayer?.role;
            
            if (!activePlayerId) {
              // No active player for user's team - show "Player Awaiting"
              setNoActivePlayer(true);
              setTeamActivePlayer(null);
            } else {
              // There is an active player
              setNoActivePlayer(false);
              setTeamActivePlayer({
                playerId: activePlayerId,
                playerName: activePlayerName,
                playerRole: activePlayerRole,
              });
              
              // If the current user IS the active player, they should be able to play directly
              // Don't set view-only mode if they are the active player
              if (activePlayerId === user?.id) {
                setIsViewOnly(false);
                setActivePlayerInfo(null);
              }
            }
          }
          
          if (activeStatus.isViewOnly) {
            // toast.error(activeStatus.message || "Another team member is currently playing", {
            //   icon: "👀",
            //   id: "view-only-mode",
            //   duration: 5000,
            // });
            // Banner is already shown via isViewOnly state, no need for additional message
          }
          const parsedDice = deriveTeamDice(data.diceValue ?? []);
          // Only find dice for the current user's team (FLM ID) - reuse userFlmId from above
          const currentUserDice = parsedDice.find(
            (d) => (d.playerId === userFlmId || d.teamId === userFlmId) && d.diceValue != null
          );

          // 🔹 5. Update states safely
          setOnlinePlayers(ack.onlinePlayers ?? []);
          setPawns(data.pawns ?? []);
          setPlayerStats(data.players ?? []);
          console.log("player statss!!!", data.players);
          setBoardId(data.boardId ?? null);
          setAllDiceValues(parsedDice);
          
          // Get board time info
          setStartTime(data.startTime ?? null);
          setEndTime(data.endTime ?? null);
          // Store logged-in MR's stats for bottom card display
          if (data.loggedInMrStats) {
            setLoggedInMrStats(data.loggedInMrStats);
            console.log('[joinGame] Logged-in MR stats:', data.loggedInMrStats);
            
            // ✅ If MR has an unplayed dice roll, restore it and force move
            if (data.loggedInMrStats.unplayedDiceValue != null && user?.role === "MR" && user?.id === data.loggedInMrStats.mrId) {
              console.log('[joinGame] MR rejoined with unplayed dice:', data.loggedInMrStats.unplayedDiceValue);
              setDiceValue(data.loggedInMrStats.unplayedDiceValue);
              skipRollEmitRef.current = true;
              lastRolledRef.current = data.loggedInMrStats.unplayedDiceValue;
            // toast.error(`You have an unplayed dice roll (${data.loggedInMrStats.unplayedDiceValue}). Please make your move.`, {
            //   icon: "🎲",
            //   id: "unplayed-dice-restored",
            //   duration: 5000,
            // });
            showBannerMessage(`You have an unplayed dice roll (${data.loggedInMrStats.unplayedDiceValue}). Please make your move.`, 5000);
            }
          }
          
          // Check for dice value from team dice (for FLMs or if no unplayed dice)
          if (currentUserDice?.diceValue != null && data.loggedInMrStats?.unplayedDiceValue == null) {
            setDiceValue(currentUserDice.diceValue);
            skipRollEmitRef.current = true;
            lastRolledRef.current = currentUserDice.diceValue;
          } else if (data.loggedInMrStats?.unplayedDiceValue == null) {
            setDiceValue(null);
            skipRollEmitRef.current = false;
            lastRolledRef.current = null;
            
            // Also clear allDiceValues for this team to remove stale dice display
            const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
            setAllDiceValues((prev) => 
              prev.map((d) => 
                (d.playerId === userFlmId || d.teamId === userFlmId) 
                  ? { ...d, diceValue: null } 
                  : d
              )
            );
          }
          setLoading(false);
          // toast.success("Successfully joined game!", {
          //   id: "successfull-join-game",
          // });
          showBannerMessage("Successfully entered game!", 3000);
        });
      } catch (err) {
        // 🔹 5. Unexpected error
        setLoading(false);
        console.error("Join function crashed", err);
        // toast.error("Something went wrong while joining the game.", {
        //   id: "unsuccessful-join-game",
        // });
        showBannerMessage("Something went wrong while joining the game.", 3000);
      }
    };

    if (s.connected) join();

    const onConnect = () => {
      // console.log("socket connected:", s.id);
      join();
    };

    const onError = (err) => console.error("socket error", err);

    const onTurnStateUpdate = (data) => {
      if (!data) return;
      if (data.boardId && data.boardId !== boardId) return; // optional guard

      setTurnState(data);
    };

    // player joined
    const onPlayerJoined = ({
      socketId,
      playerId,
      playerName,
      teamName,
      turnState,
    }) => {
      // Check using ref (current state), outside of updater
      const exists = onlinePlayersRef.current.some(
        (p) => p.socketId === socketId
      );
      if (exists) return;

      // toast.custom(
      //   () => (
      //     <div className="flex items-center gap-3 bg-white/90 backdrop-blur-lg border border-gray-200 rounded-2xl px-4 py-3 shadow-xl max-w-md">
      //       <div className="shrink-0 w-10 h-10 bg-linear-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center">
      //         <svg
      //           className="w-5 h-5 text-white"
      //           fill="none"
      //           stroke="currentColor"
      //           viewBox="0 0 24 24"
      //         >
      //           <path
      //             strokeLinecap="round"
      //             strokeLinejoin="round"
      //             strokeWidth={2}
      //             d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
      //           />
      //         </svg>
      //       </div>
      //       <div className="flex-1">
      //         <p className="text-sm font-semibold text-gray-900">
      //           New Team Joined
      //         </p>
      //         <p className="text-xs text-gray-600">
      //           <span className="px-1 py-0.5 rounded-lg bg-black/20">
      //             {teamName || playerName || playerId}
      //           </span>{" "}
      //           have joined the board
      //         </p>
      //       </div>
      //     </div>
      //   ),
      //   { id: "playerJoined", duration: 3000 }
      // );
      // ✅ Show banner message instead of toast
      const teamDisplayName = teamName || playerName || playerId;
      showBannerMessage(`${teamDisplayName} have entered the board`, 3000);

      // ✅ Updater function is now pure
      setOnlinePlayers((prev) => [...prev, { socketId, playerId }]);
    };

    // player left
    const onPlayerLeft = ({ playerId }) => {
      // toast.custom(
      //   () => (
      //     <div className="flex items-center gap-3 bg-white/90 backdrop-blur-lg border border-gray-200 rounded-2xl px-4 py-3 shadow-xl max-w-md">
      //       <div className="shrink-0 w-10 h-10 bg-linear-to-br from-red-500 to-red-600 rounded-full flex items-center justify-center">
      //         <svg
      //           className="w-5 h-5 text-white"
      //           fill="none"
      //           stroke="currentColor"
      //           viewBox="0 0 24 24"
      //         >
      //           <path
      //             strokeLinecap="round"
      //             strokeLinejoin="round"
      //             strokeWidth={2}
      //             d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
      //           />
      //         </svg>
      //       </div>
      //       <div className="flex-1">
      //         <p className="text-sm font-semibold text-gray-900">
      //           Team Left
      //         </p>
      //         <p className="text-xs text-gray-600">
      //           <span className="px-1 py-0.5 rounded-lg bg-black/20">
      //             {
      //               playerStatsRef.current.find(
      //                 (player) => playerId === player.playerId
      //               )?.teamName
      //             }
      //           </span>{" "}
      //           have left the board
      //         </p>
      //       </div>
      //     </div>
      //   ),
      //   { id: "playerLeft", duration: 3000 }
      // );
      const teamName = playerStatsRef.current.find(
        (player) => playerId === player.playerId
      )?.teamName || playerId;
      showBannerMessage(`${teamName} have left the board`, 3000);
      setOnlinePlayers((prev) => prev.filter((p) => p.playerId !== playerId));
    };

    // Handle active player left (when endTime was NULL and player left/switched tabs)
    const onActivePlayerLeft = ({ boardId: eventBoardId, playerId, flmId, turnState }) => {
      if (eventBoardId !== boardId) return;
      
      // Update playerStats for ALL teams to remove active player information
      setPlayerStats((prev) => 
        prev.map((p) => {
          if (p.playerId === flmId) {
            return {
              ...p,
              activePlayer: null,
              activePlayerId: null,
              activePlayerName: null,
              activePlayerRole: null,
              // Clear MR-specific stats when active player leaves (will revert to team/logged-in user stats)
              mrBoardMoves: null,
              diceRolled: null,
              mrMoves: null,
            };
          }
          return p;
        })
      );
      
      // Check if this is for the user's team
      const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
      if (flmId === userFlmId) {
        setNoActivePlayer(true);
        setTeamActivePlayer(null);
        setIsViewOnly(true);
        setActivePlayerInfo(null);
        
        // Clear dice state since the active player left
        setDiceValue(null);
        skipRollEmitRef.current = false;
        lastRolledRef.current = null;
        
        // toast.error("Player left - Click 'Join' to become active", {
        //   id: "player-left-click-join",
        //   duration: 5000,
        // });
        showBannerMessage("Player left - Click 'Join' to become active", 5000);
      }
      
      // Clear dice value for the team that left (in allDiceValues)
      setAllDiceValues((prev) => 
        prev.map((d) => 
          (d.playerId === flmId || d.teamId === flmId) 
            ? { ...d, diceValue: null } 
            : d
        )
      );
      
      // Update turn state if provided (to stop timer if < 2 active players)
      if (turnState) {
        // The turnStateUpdate event will be emitted separately, but we can handle it here too
      }
    };

    // Handle active player joined (when someone clicks Join button)
    const onActivePlayerJoined = ({ boardId: eventBoardId, playerId, playerName, playerRole, flmId, turnState, loggedInMrStats: newMrStats }) => {
      if (eventBoardId !== boardId) return;
      
      // Update logged-in MR's stats if this is the current user joining
      // loggedInMrStats is broadcast to all players but only relevant for the user who joined
      // Check if it's for the current user by comparing mrId with current user's ID
      const currentUserId = userRef.current?.id || user?.id;
      if (newMrStats && newMrStats.mrId) {
        // Check if this is for the current user (MR) - ONLY update if mrId matches current user
        const isForCurrentUser = newMrStats.mrId === currentUserId;
        
        if (isForCurrentUser) {
          console.log('[onActivePlayerJoined] Updating logged-in MR stats for current user:', newMrStats);
          setLoggedInMrStats(newMrStats);
          
          // ✅ If MR has an unplayed dice roll, restore it and force move
          if (newMrStats.unplayedDiceValue != null) {
            const diceVal = Number(newMrStats.unplayedDiceValue);
            console.log('[onActivePlayerJoined] MR rejoined with unplayed dice:', diceVal);
            
            // Set the dice value for the current user
            setDiceValue(diceVal);
            skipRollEmitRef.current = true;
            lastRolledRef.current = diceVal;
            
            // Also update allDiceValues to show the dice in the team display
            const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
            setAllDiceValues((prev) => {
              const updated = [...prev];
              const teamIndex = updated.findIndex((d) => d.playerId === userFlmId || d.teamId === userFlmId);
              if (teamIndex >= 0) {
                updated[teamIndex] = {
                  ...updated[teamIndex],
                  diceValue: diceVal,
                  rolledAt: newMrStats.unplayedDiceRolledAt || new Date().toISOString(),
                };
              } else {
                // Add new entry if not found
                updated.push({
                  playerId: userFlmId,
                  teamId: userFlmId,
                  diceValue: diceVal,
                  rolledAt: newMrStats.unplayedDiceRolledAt || new Date().toISOString(),
                });
              }
              return updated;
            });
            
            // toast.error(`You have an unplayed dice roll (${diceVal}). Please make your move.`, {
            //   icon: "🎲",
            //   id: "unplayed-dice-restored-active",
            //   duration: 5000,
            // });
            showBannerMessage(`You have an unplayed dice roll (${diceVal}). Please make your move.`, 5000);
          } else {
            // ✅ No unplayed dice - ensure we can roll
            console.log('[onActivePlayerJoined] No unplayed dice - resetting skipRollEmitRef');
            setDiceValue(null);
            skipRollEmitRef.current = false;
            lastRolledRef.current = null;
            
            // Also clear allDiceValues for this team to remove stale dice display
            const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
            setAllDiceValues((prev) => 
              prev.map((d) => 
                (d.playerId === userFlmId || d.teamId === userFlmId) 
                  ? { ...d, diceValue: null } 
                  : d
              )
            );
          }
        } else {
          console.log('[onActivePlayerJoined] loggedInMrStats received but not for current user:', {
            newMrStatsMrId: newMrStats.mrId,
            currentUserId,
            playerId,
            userRole: user?.role,
            userId: user?.id
          });
        }
      } else {
        // ✅ No loggedInMrStats - ensure we can roll
        console.log('[onActivePlayerJoined] No loggedInMrStats - resetting skipRollEmitRef');
        setDiceValue(null);
        skipRollEmitRef.current = false;
        lastRolledRef.current = null;
      }
      
      // Update playerStats for ALL teams to reflect new active player
      setPlayerStats((prev) => 
        prev.map((p) => {
          if (p.playerId === flmId) {
            return {
              ...p,
              activePlayer: { id: playerId, name: playerName, role: playerRole },
              activePlayerId: playerId,
              activePlayerName: playerName,
              activePlayerRole: playerRole,
            };
          }
          return p;
        })
      );
      
      // Check if this is for the user's team
      const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
      if (flmId === userFlmId) {
        setNoActivePlayer(false);
        setTeamActivePlayer({ playerId, playerName, playerRole });
        
        // Update isViewOnly based on whether it's the current user
        const isCurrentUser = playerId === user?.id;
        setIsViewOnly(!isCurrentUser);
        setActivePlayerInfo(isCurrentUser ? null : { playerId, playerName, playerRole });
        
        if (isCurrentUser) {
          // toast.success("You are now the active player!", {
          //   id: "you-are-now-the-active-player",
          //   duration: 3000,
          // });
          showBannerMessage("You are now the active player!", 3000);
        } else {
          // toast.error(`${playerName} joined as active player`, {
          //   id: "other-joined-as-active-player",
          //   duration: 3000,
          // });
          showBannerMessage(`${playerName} joined as active player`, 3000);
        }
      } else {
        // Notify about other teams joining
        // toast.error(`${playerName} joined as active player`, {
        //   id: "other-joined-as-active-player",
        //   duration: 3000,
        // });
        showBannerMessage(`${playerName} joined as active player`, 3000);
      }
      
      // Update turn state if provided (to start/stop timer)
      if (turnState) {
        // The turnStateUpdate event will be emitted separately, but we can handle it here too
        // This ensures the UI reflects the correct game state
      }
    };

    const onPlayerStartedRolling = (data) => {
      setRollingPlayerId((prev) => [...prev, data.playerId]);
    };

    const onDiceRolled = (data) => {
      const updatedDice = data.allPlayersDice || [];
      const rolledPlayerId = data.playerId; // This is the MR ID (actor who rolled)
      const rolledTeamId = data.teamId; // This is the FLM ID (team ID)
      const isLocked = data?.isAllPawnsLocked && data?.diceValue !== 6;
      setRollingPlayerId((prev) => prev.filter((id) => id !== rolledPlayerId));
      
      const teamMapped = deriveTeamDice(updatedDice);
      setAllDiceValues(teamMapped);

      // Only update diceValue if the roll was for the current user's team
      const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
      const isCurrentUserTeam = rolledTeamId === userFlmId;
      
      if (isCurrentUserTeam) {
        // Find dice for the current user's team
        const teamEntry = teamMapped.find((p) => p.teamId === userFlmId || p.playerId === userFlmId);
        const displayValue = teamEntry?.diceValue != null ? teamEntry.diceValue : null;

        if (displayValue != null) {
          setDiceValue(displayValue);
          lastRolledRef.current = displayValue;
        }
      } else {
        // Another team rolled - don't update our dice value
        // We should only see our own team's dice
        console.log('[onDiceRolled] Another team rolled - not updating dice value:', {
          rolledTeamId,
          userFlmId,
          isCurrentUserTeam
        });
      }

      // 🔄 Update player stats immediately with updated diceRolled count
      if (data.updatedPlayers && Array.isArray(data.updatedPlayers)) {
        console.log('[onDiceRolled] Received updatedPlayers from backend:', JSON.stringify(data.updatedPlayers, null, 2));
        setPlayerStats((prev) => {
          console.log('[onDiceRolled] Previous playerStats:', JSON.stringify(prev.map(p => ({
            playerId: p.playerId,
            activePlayerId: p.activePlayerId,
            activePlayerRole: p.activePlayerRole,
            mrBoardMoves: p.mrBoardMoves,
            moves: p.moves,
            diceRolled: p.diceRolled,
            currentDiceRollBalance: p.currentDiceRollBalance
          })), null, 2));
          
          const updated = [...prev];
          data.updatedPlayers.forEach((updatedPlayer) => {
            const index = updated.findIndex((p) => p.playerId === updatedPlayer.playerId);
            if (index !== -1) {
              // Merge updated stats (diceRolled, currentDiceRollBalance, mrBoardMoves)
              const before = { ...updated[index] };
              updated[index] = {
                ...updated[index],
                diceRolled: updatedPlayer.diceRolled,
                currentDiceRollBalance: updatedPlayer.currentDiceRollBalance,
                mrBoardMoves: updatedPlayer.mrBoardMoves,
                activePlayerId: updatedPlayer.activePlayerId,
                activePlayerRole: updatedPlayer.activePlayerRole,
              };
              console.log(`[onDiceRolled] Updated player ${updatedPlayer.playerId}:`, {
                before: {
                  mrBoardMoves: before.mrBoardMoves,
                  moves: before.moves,
                  diceRolled: before.diceRolled,
                  currentDiceRollBalance: before.currentDiceRollBalance,
                  activePlayerId: before.activePlayerId,
                  activePlayerRole: before.activePlayerRole,
                },
                after: {
                  mrBoardMoves: updated[index].mrBoardMoves,
                  moves: updated[index].moves,
                  diceRolled: updated[index].diceRolled,
                  currentDiceRollBalance: updated[index].currentDiceRollBalance,
                  activePlayerId: updated[index].activePlayerId,
                  activePlayerRole: updated[index].activePlayerRole,
                }
              });
            } else {
              console.warn(`[onDiceRolled] Player ${updatedPlayer.playerId} not found in playerStats`);
            }
          });
          console.log('[onDiceRolled] Final updated playerStats:', JSON.stringify(updated.map(p => ({
            playerId: p.playerId,
            activePlayerId: p.activePlayerId,
            activePlayerRole: p.activePlayerRole,
            mrBoardMoves: p.mrBoardMoves,
            moves: p.moves,
            diceRolled: p.diceRolled,
            currentDiceRollBalance: p.currentDiceRollBalance
          })), null, 2));
          return updated;
        });
      }

      // 🔄 Update logged-in MR's stats immediately after roll - ONLY if it's for the current logged-in user
      const currentUserId = userRef.current?.id || user?.id;
      if (data.loggedInMrStats && data.loggedInMrStats.mrId === currentUserId) {
        console.log('[onDiceRolled] Updating logged-in MR stats for current user:', data.loggedInMrStats);
        setLoggedInMrStats(data.loggedInMrStats);
      } else if (data.loggedInMrStats) {
        console.log('[onDiceRolled] Ignoring loggedInMrStats - not for current user:', {
          receivedMrId: data.loggedInMrStats.mrId,
          currentUserId
        });
      }

      if (isLocked) {
        setTimeout(() => {
          setDiceValue(null);
        }, 1500);
      }
    };

    const onDiceCleared = (data) => {
      const updatedDice = deriveTeamDice(data.allPlayersDice || []);
      const rolledPlayerId = data.playerId;

      const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
      if (rolledPlayerId === userFlmId && rolledPlayerId !== userRef.current?.id) {
        setDiceValue(null);
      }

      setAllDiceValues(updatedDice);

      if (rolledPlayerId === userRef.current?.id) {
        setDiceValue(null);
        skipRollEmitRef.current = false;
        lastRolledRef.current = null;
      }
    };

   const onPawnMoved = (data) => {
  console.log("broadcast for pawnMoved", data);
  const payload = data?.data;
  if (!payload) return;

  const {
    updatedPawns = [],
    updatedPlayers = [],
    updatedDice = [],
    movedPawn,
    capturedPawns = [],
    loggedInMrStats: newMrStats,
  } = payload;
  
  // 🔄 Update logged-in MR's stats immediately after move - ONLY if it's for the current logged-in user
  const currentUserId = userRef.current?.id || user?.id;
  if (newMrStats && newMrStats.mrId === currentUserId) {
    console.log('[onPawnMoved] Updating logged-in MR stats for current user:', newMrStats);
    setLoggedInMrStats(newMrStats);
  } else if (newMrStats) {
    console.log('[onPawnMoved] Ignoring loggedInMrStats - not for current user:', {
      receivedMrId: newMrStats.mrId,
      currentUserId
    });
  }

  // Small helpers to merge arrays by id
  const mergePawns = (prev) => {
    if (!updatedPawns.length) return prev;
    const map = new Map(prev.map((p) => [p.id, p]));

    for (const u of updatedPawns) {
      const prevPawn = map.get(u.id) || {};
      map.set(u.id, { ...prevPawn, ...u });
    }

    return Array.from(map.values());
  };

  const mergePlayers = (prev) => {
    if (!updatedPlayers.length) return prev;
    const map = new Map(prev.map((p) => [p.playerId, p]));

    for (const u of updatedPlayers) {
      const prevPlayer = map.get(u.playerId) || {};
      map.set(u.playerId, { ...prevPlayer, ...u });
    }

    return Array.from(map.values());
  };

  const mergeDice = (prev) => {
    if (!updatedDice.length) return prev;
    // Combine previous aggregated dice with new actor-level updates, then re-derive team mapping
    const combined = [...prev, ...updatedDice];
    return deriveTeamDice(combined);
  };

  // ✅ NEW: Helper to merge pawns but EXCLUDE captured pawns from the update
  const mergePawnsExceptCaptured = (prev) => {
    if (!updatedPawns.length) return prev;
    const map = new Map(prev.map((p) => [p.id, p]));
    
    // Get list of captured pawn IDs
    const capturedPawnIds = capturedPawns.map(c => c.pawnId);

    for (const u of updatedPawns) {
      // ✅ Skip updating captured pawns (they will animate backward first)
      if (capturedPawnIds.includes(u.id)) {
        continue;
      }
      
      const prevPawn = map.get(u.id) || {};
      map.set(u.id, { ...prevPawn, ...u });
    }

    return Array.from(map.values());
  };

  // If there is a moved pawn, we want to ANIMATE FIRST
  if (movedPawn) {
    const { pawnId, prevPosition, steps, playerId } = movedPawn;

    const idx = pawnsRef.current.findIndex((p) => p.id === pawnId);

    if (idx === -1) {
      console.warn(`⚠️ Pawn ${pawnId} not found in current state`);
      setPawns(mergePawns);
      setPlayerStats(mergePlayers);
      setAllDiceValues(mergeDice);

      if (playerId === boardPlayerIdRef.current) {
        setDiceValue(null);
        skipRollEmitRef.current = false;
        lastRolledRef.current = null;
        unlockMove("fallback idx === -1", pawnId);
      }
      return;
    }

    const path = getAnimationPathRef.current(prevPosition, steps, playerId);

    if (!path || path.length <= 1) {
      console.warn(`⚠️ Invalid path for pawn ${pawnId}:`, path);
      setPawns(mergePawns);
      setPlayerStats(mergePlayers);
      setAllDiceValues(mergeDice);

      if (playerId === boardPlayerIdRef.current) {
        setDiceValue(null);
        skipRollEmitRef.current = false;
        lastRolledRef.current = null;
        
        // Also clear dice from allDiceValues for this team
        const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
        setAllDiceValues((prev) => {
          return prev.map((d) => {
            if ((d.playerId === userFlmId || d.teamId === userFlmId) && d.diceValue != null) {
              return { ...d, diceValue: null };
            }
            return d;
          });
        });
        
        unlockMove("no valid path", pawnId);
      }
      return;
    }

    setAnimatingPawn(pawnId);

    // Animate moving pawn FIRST
    animatePawnMovementRef.current(idx, path, pawnId, () => {
      // ✅ Update state but EXCLUDE captured pawns (they haven't animated backward yet)
      setPawns(mergePawnsExceptCaptured);
      setPlayerStats(mergePlayers);
      setAllDiceValues(mergeDice);
      setAnimatingPawn(null);

      // Check if this move is for the current user's team
      const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
      const isCurrentUserMove = playerId === boardPlayerIdRef.current || playerId === userFlmId;
      
      if (isCurrentUserMove) {
        // Immediately clear move lock and dice so user can roll again
        console.log('[onPawnMoved] Clearing dice after move - before:', {
          playerId,
          boardPlayerIdRef: boardPlayerIdRef.current,
          userFlmId,
          diceValue,
          skipRollEmitRef: skipRollEmitRef.current,
          lastRolledRef: lastRolledRef.current
        });
        
        setDiceValue(null);
        skipRollEmitRef.current = false;
        lastRolledRef.current = null;
        
        // Also clear dice from allDiceValues for this team
        setAllDiceValues((prev) => {
          return prev.map((d) => {
            if ((d.playerId === userFlmId || d.teamId === userFlmId) && d.diceValue != null) {
              return { ...d, diceValue: null };
            }
            return d;
          });
        });
        
        console.log('[onPawnMoved] Clearing dice after move - after:', {
          skipRollEmitRef: skipRollEmitRef.current,
          lastRolledRef: lastRolledRef.current
        });
        
        unlockMove("animation done", pawnId);
      }

      // ✅ Check if there are captured pawns to animate
      if (capturedPawns && capturedPawns.length > 0) {
        setTimeout(() => {
          let completedAnimations = 0;

          capturedPawns.forEach((captured) => {
            const { pawnId: capPawnId, prevPosition, stepsToBase, playerId: capPlayerId } = captured;

            const capIdx = pawnsRef.current.findIndex((p) => p.id === capPawnId);

            if (capIdx === -1) {
              completedAnimations++;
              return;
            }

            // Generate BACKWARD path (negative steps)
            const backwardPath = getAnimationPathRef.current(
              prevPosition,
              -stepsToBase,
              capPlayerId
            );

            if (!backwardPath || backwardPath.length <= 1) {
              completedAnimations++;
              return;
            }

            // Animate backward movement
            animatePawnMovementRef.current(capIdx, backwardPath, capPawnId, () => {
              completedAnimations++;

              // ✅ NOW update ALL pawns (including captured ones to base)
              if (completedAnimations === capturedPawns.length) {
                setPawns(mergePawns);
              }
            });
          });

          // If no animations started, update immediately
          if (completedAnimations === capturedPawns.length) {
            setPawns(mergePawns);
          }
        }, 2000); // ✅ 2-second delay
      }
    });
  } else if (capturedPawns && capturedPawns.length > 0) {
    // If no moved pawn but there are captured pawns
    setTimeout(() => {
      let completedAnimations = 0;

      capturedPawns.forEach((captured) => {
        const { pawnId, prevPosition, stepsToBase, playerId } = captured;

        const idx = pawnsRef.current.findIndex((p) => p.id === pawnId);

        if (idx === -1) {
          completedAnimations++;
          return;
        }

        const backwardPath = getAnimationPathRef.current(
          prevPosition,
          -stepsToBase,
          playerId
        );

        if (!backwardPath || backwardPath.length <= 1) {
          completedAnimations++;
          return;
        }

        animatePawnMovementRef.current(idx, backwardPath, pawnId, () => {
          completedAnimations++;

          if (completedAnimations === capturedPawns.length) {
            setPawns(mergePawns);
            setPlayerStats(mergePlayers);
            setAllDiceValues(mergeDice);
          }
        });
      });

      if (completedAnimations === capturedPawns.length) {
        setPawns(mergePawns);
        setPlayerStats(mergePlayers);
        setAllDiceValues(mergeDice);
      }
    }, 2000);
  } else {
    // No animation, direct state update
    setPawns(mergePawns);
    setPlayerStats(mergePlayers);
    setAllDiceValues(mergeDice);
  }
};


    s.on("connect", onConnect);
    s.on("connect_error", onError);
    s.on("reconnect_error", onError);
    s.on("error", onError);

    // listeners
    s.on("playerJoined", onPlayerJoined);
    s.on("playerLeft", onPlayerLeft);
    s.on("activePlayerLeft", onActivePlayerLeft);
    s.on("activePlayerJoined", onActivePlayerJoined);
    s.on("playerStartedRolling", onPlayerStartedRolling);
    s.on("diceRolled", onDiceRolled);
    s.on("diceCleared", onDiceCleared);
    s.on("pawnMoved", onPawnMoved);
    s.on("turnStateUpdate", onTurnStateUpdate);

    return () => {
      s.off("connect", onConnect);
      s.off("connect_error", onError);
      s.off("reconnect_error", onError);
      s.off("error", onError);

      s.off("playerJoined", onPlayerJoined);
      s.off("playerLeft", onPlayerLeft);
      s.off("activePlayerLeft", onActivePlayerLeft);
      s.off("activePlayerJoined", onActivePlayerJoined);
      s.off("playerStartedRolling", onPlayerStartedRolling);
      s.off("diceRolled", onDiceRolled);
      s.off("diceCleared", onDiceCleared);
      s.off("pawnMoved", onPawnMoved);
      s.off("turnStateUpdate", onTurnStateUpdate);
    };
  }, [user, boardId]);

  // Handle join button click
  const handleJoinAsActive = () => {
    // Prevent non-MR users (FLM, SLM, TLM, Admin, etc.) from joining
    if (user?.role !== "MR") {
      console.log('[handleJoinAsActive] Non-MR user cannot join as active:', user?.role);
      showBannerMessage("Only MR users can join as active players", 3000);
      return;
    }
    if (!socketRef.current || !boardId || !user) return;
    
    socketRef.current.emit("joinGameAsActive", {
      boardId,
      playerId: boardPlayerIdRef.current,
      userId: user?.id,
    }, (ack) => {
      if (!ack?.ok) {
        
        showBannerMessage(ack?.msg || "Failed to join as active player", 3000);
      } else {
        // Update logged-in MR's stats when successfully joined
        if (ack.data?.loggedInMrStats) {
          console.log('[handleJoinAsActive] Updating logged-in MR stats:', ack.data.loggedInMrStats);
          setLoggedInMrStats(ack.data.loggedInMrStats);
          
          // ✅ If MR has an unplayed dice roll, restore it and force move
          if (ack.data.loggedInMrStats.unplayedDiceValue != null) {
            const diceVal = Number(ack.data.loggedInMrStats.unplayedDiceValue);
            console.log('[handleJoinAsActive] MR rejoined with unplayed dice:', diceVal);
            
            // Set the dice value for the current user
            setDiceValue(diceVal);
            skipRollEmitRef.current = true;
            lastRolledRef.current = diceVal;
            
            // Also update allDiceValues to show the dice in the team display
            const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
            setAllDiceValues((prev) => {
              const updated = [...prev];
              const teamIndex = updated.findIndex((d) => d.playerId === userFlmId || d.teamId === userFlmId);
              if (teamIndex >= 0) {
                updated[teamIndex] = {
                  ...updated[teamIndex],
                  diceValue: diceVal,
                  rolledAt: ack.data.loggedInMrStats.unplayedDiceRolledAt || new Date().toISOString(),
                };
              } else {
                // Add new entry if not found
                updated.push({
                  playerId: userFlmId,
                  teamId: userFlmId,
                  diceValue: diceVal,
                  rolledAt: ack.data.loggedInMrStats.unplayedDiceRolledAt || new Date().toISOString(),
                });
              }
              return updated;
            });
            
            showBannerMessage(`You have an unplayed dice roll (${diceVal}). Please make your move.`, 5000);
          } else {
            // ✅ No unplayed dice - ensure we can roll
            console.log('[handleJoinAsActive] No unplayed dice - resetting skipRollEmitRef');
            setDiceValue(null);
            skipRollEmitRef.current = false;
            lastRolledRef.current = null;
            
            // Also clear allDiceValues for this team to remove stale dice display
            const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
            setAllDiceValues((prev) => 
              prev.map((d) => 
                (d.playerId === userFlmId || d.teamId === userFlmId) 
                  ? { ...d, diceValue: null } 
                  : d
              )
            );
          }
        } else {
          // ✅ No loggedInMrStats - ensure we can roll
          console.log('[handleJoinAsActive] No loggedInMrStats - resetting skipRollEmitRef');
          setDiceValue(null);
          skipRollEmitRef.current = false;
          lastRolledRef.current = null;
          
          // Also clear allDiceValues for this team to remove stale dice display
          const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
          setAllDiceValues((prev) => 
            prev.map((d) => 
              (d.playerId === userFlmId || d.teamId === userFlmId) 
                ? { ...d, diceValue: null } 
                : d
            )
          );
        }
        
        // ✅ Update view-only mode and active player states since user just joined as active
        setIsViewOnly(false);
        setNoActivePlayer(false);
        setTeamActivePlayer({
          playerId: user?.id,
          playerName: user?.name,
          playerRole: user?.role,
        });
        setActivePlayerInfo(null);
        
        // ✅ Update playerStats to reflect the user as the active player for their team
        const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
        setPlayerStats((prev) => 
          prev.map((p) => {
            if (p.playerId === userFlmId) {
              return {
                ...p,
                activePlayer: { id: user?.id, name: user?.name, role: user?.role },
                activePlayerId: user?.id,
                activePlayerName: user?.name,
                activePlayerRole: user?.role,
              };
            }
            return p;
          })
        );
        
        console.log('[handleJoinAsActive] Successfully joined - set isViewOnly=false, noActivePlayer=false');
      }
    });
  };

  // Handle tab visibility change - emit playerLeft when switching browser tabs
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && socketRef.current && boardId && user) {
        // Tab is hidden (switched to another browser tab)
        socketRef.current.emit("playerLeft", {
          boardId,
          playerId: boardPlayerIdRef.current,
          userId: user?.id,
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [boardId, user]);

  // Handle component unmount - emit playerLeft when navigating away from Play page
  useEffect(() => {
    return () => {
      // Component is unmounting (user navigated away from Play page or switched tabs)
      // Use refs instead of state values since state might be null during unmount
      const currentBoardId = boardIdRef.current;
      const currentUser = userRef.current;
      
      if (socketRef.current && socketRef.current.connected && currentBoardId && currentUser) {
        console.log("[MyGameBoard] Component unmounting - emitting playerLeft", {
          boardId: currentBoardId,
          playerId: boardPlayerIdRef.current,
          userId: currentUser?.id,
        });
        socketRef.current.emit("playerLeft", {
          boardId: currentBoardId,
          playerId: boardPlayerIdRef.current,
          userId: currentUser?.id,
        }, (ack) => {
          console.log("[MyGameBoard] playerLeft ack:", ack);
        });
      } else {
        console.log("[MyGameBoard] Component unmounting but socket not connected or missing data", {
          socketExists: !!socketRef.current,
          socketConnected: socketRef.current?.connected,
          boardId: currentBoardId,
          hasUser: !!currentUser,
        });
      }
    };
  }, []); // Empty dependency array - we use refs which don't need to be in dependencies

  useEffect(() => {
    // If no turnState yet or not in turn mode => no timer
    if (!turnState || turnState.mode !== "turn") {
      setTurnSecondsLeft(null);
      return;
    }

    const currentTurnPlayerId = turnState.currentTurnPlayerId;
    if (!currentTurnPlayerId) {
      setTurnSecondsLeft(null);
      return;
    }

    // We want to show a timer for whoever's turn it is
    // (If you only want for "me", you can check if currentTurnPlayerId === userRef.current?.id)
    const TOTAL = 30; // seconds
    setTurnSecondsLeft(TOTAL);

    const startTime = Date.now();

    const intervalId = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = TOTAL - elapsed;

      if (remaining <= 0) {
        setTurnSecondsLeft(0);
        clearInterval(intervalId);
      } else {
        setTurnSecondsLeft(remaining);
      }
    }, 1000);

    // Cleanup if turn changes or component unmounts
    return () => {
      clearInterval(intervalId);
    };
  }, [turnState?.mode, turnState?.currentTurnPlayerId]);

  const pawnsGroupedByPlayer = useMemo(() => {
    // 1) Group pawns by playerId first
    const temp = {};

    for (const p of pawns || []) {
      const playerId = p.playerId;
      if (!playerId) continue;

      const pawnObj = {
        id: p.id,
        boardId: p.boardId,
        playerId: p.playerId,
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

    // 2) Create ordered object following color sequence
    const colorOrder = ["blue", "red", "green", "yellow"];
    const ordered = {};

    // Sort playerIds by their color
    const sortedPlayerIds = Object.keys(temp).sort((a, b) => {
      const colorA = (temp[a].color || "").toLowerCase();
      const colorB = (temp[b].color || "").toLowerCase();

      const indexA = colorOrder.indexOf(colorA);
      const indexB = colorOrder.indexOf(colorB);

      // If color not found, put at end
      const posA = indexA === -1 ? 999 : indexA;
      const posB = indexB === -1 ? 999 : indexB;

      return posA - posB;
    });

    // Build ordered object
    for (const playerId of sortedPlayerIds) {
      ordered[playerId] = temp[playerId];
    }

    return ordered;
  }, [pawns]);

  useEffect(() => {
    if (diceValue === null || skipRollEmitRef.current) {
      if (diceValue !== null && skipRollEmitRef.current) {
        console.log('[rollDice useEffect] Blocked by skipRollEmitRef:', {
          diceValue,
          skipRollEmitRef: skipRollEmitRef.current,
          lastRolledRef: lastRolledRef.current
        });
      }
      return;
    }
    if (lastRolledRef.current === diceValue) {
      console.log('[rollDice useEffect] Blocked by lastRolledRef match:', {
        diceValue,
        lastRolledRef: lastRolledRef.current
      });
      return;
    }

    // 🔒 BALANCE CHECK BEFORE ROLLING - Check balance before emitting roll
    // Use loggedInMrStats for MRs (most accurate), otherwise use playerStats
    let balanceToCheck = 0;
    
    if (loggedInMrStats && user?.role === 'MR' && loggedInMrStats.mrId === user?.id) {
      // Use MR's actual balance from loggedInMrStats
      balanceToCheck = loggedInMrStats.currentDiceRollBalance ?? 0;
      console.log('[rollDice useEffect] Using loggedInMrStats balance:', balanceToCheck);
    } else {
      const userTeamPlayer = playerStats.find((p) => p.playerId === boardPlayerId);
      if (userTeamPlayer) {
        balanceToCheck = userTeamPlayer.currentDiceRollBalance || 0;
        console.log('[rollDice useEffect] Using playerStats balance:', balanceToCheck);
      }
    }
    
    // If balance is 0 or less, prevent roll and show toast
    if (balanceToCheck <= 0) {
      console.log("Roll prevented: Insufficient dice rolls, balance:", balanceToCheck);
      setDiceValue(null);
      lastRolledRef.current = null;
      showBannerMessage("Insufficient dice rolls. Please upload to earn more.", 3000);
      return;
    }

    const myPlayerData = pawnsGroupedByPlayer?.[boardPlayerId];
    const myPawns = myPlayerData?.pawns || [];
    const myColor = myPlayerData?.color;

    let validMoves = !shouldAutoClearDice(myPawns, diceValue, myColor);

    const payload = {
      boardId,
      playerId: boardPlayerIdRef.current,
      userId: userRef.current?.id, // Actual user id for active player checking
      diceValue,
      validMoves,
    };

    lastRolledRef.current = diceValue;

    socketRef.current?.emit("rollDice", payload, (ack) => {
      // console.log("roll Dice ack:", ack);
      if (!ack?.ok) {
        console.log("Roll rejected:", ack?.msg);
        lastRolledRef.current = null;
        setDiceValue(null); // Clear dice value on error
        
        // Handle view-only mode response from server
        if (ack?.isViewOnly) {
          setIsViewOnly(true);
          setActivePlayerInfo(ack?.activePlayer ?? null);
          // Banner is already shown via isViewOnly state
        } else {
          // Show banner for all other errors (including balance errors)
          showBannerMessage(ack?.msg || "Failed to roll dice", 3000);
        }
      }
    });
  }, [diceValue, pawnsGroupedByPlayer, boardPlayerId, boardId, playerStats, user]);

  // ===== main move handler =====
  const movePawn = useCallback(
    (pawnId) => {
      // Block moves in view-only mode
      if (isViewOnly) {
        // Banner is already shown via isViewOnly state
        return;
      }

      const playerId = boardPlayerIdRef.current;

      if (diceValue === null) return;
      if (!boardId || !playerId || !pawnId) return;
      if (moveInFlightRef.current.locked) return;
      if (animatingPawnRef.current === pawnId) return;

      lockMove(pawnId);

      const timeoutId = setTimeout(() => {
        console.warn("⚠️ Move timeout - force unlocking");

        // 🧹 Treat as failed move: clear this dice on client
        setDiceValue(null);
        skipRollEmitRef.current = false;
        lastRolledRef.current = null;

        unlockMove("timeout");
      }, 2500);

      moveInFlightRef.current.timeoutId = timeoutId;

      emitMoveToServer(boardId, pawnId, playerId, diceValue);
    },
    [boardId, diceValue, isViewOnly]
  );

  const emitMoveToServer = (boardId, pawnId, playerId, diceValue) => {
    const payload = {
      boardId,
      pawnId,
      playerId,
      userId: userRef.current?.id, // Actual user id for active player checking
      diceValue,
    };

    // console.log("Emitting movePawn:", payload);
    socketRef.current?.emit("movePawn", payload, (ack) => {
      // console.log("movePawn ack:", ack);
      if (!ack?.ok) {
        console.log("Move rejected:", ack?.msg);
        // Revert to previous state
        setPawns((prev) => prev); // You'd need to store previous state
        unlockMove("ack error", pawnId);
        
        // Handle view-only mode response from server
        if (ack?.isViewOnly) {
          setIsViewOnly(true);
          setActivePlayerInfo(ack?.activePlayer ?? null);
          // Banner is already shown via isViewOnly state
        } else {
          // Show banner for all other errors (including balance errors)
          showBannerMessage(ack?.msg || "Failed to move pawn", 3000);
        }
      }
    });
  };
  // Get the player stat for the current user's team
  const userTeamPlayer = playerStats.find((p) => p.playerId === boardPlayerId);
  
  // If current user is an MR and is the active player, use their MR balance from loggedInMrStats
  // Otherwise use team balance from playerStats
  const playerRollBalance = (() => {
    // First check if we have loggedInMrStats for the current user (most accurate for MRs)
    if (loggedInMrStats && user?.role === 'MR' && loggedInMrStats.mrId === user?.id) {
      const balance = loggedInMrStats.currentDiceRollBalance ?? 0;
      // console.log('[playerRollBalance] Using loggedInMrStats balance:', balance);
      return balance;
    }
    
    if (!userTeamPlayer) return 0;
    
    // Check if current user is the active MR player
    const isActiveMR = user?.role === 'MR' && 
                       userTeamPlayer.activePlayerId === user?.id && 
                       userTeamPlayer.activePlayerRole === 'MR';
    
    if (isActiveMR && typeof userTeamPlayer.diceRolled === 'number') {
      // For MR, we need to check their currentDiceRollBalance (remaining balance)
      // not diceRolled (total rolled). The backend sends currentDiceRollBalance for MRs
      return userTeamPlayer.currentDiceRollBalance || 0;
    }
    
    // Otherwise use team balance
    return userTeamPlayer.currentDiceRollBalance || 0;
  })();
  
  const playerHomeCount =
    userTeamPlayer?.home || 0;

  const mode = turnState?.mode ?? "free";
  const isMyTurn = turnState?.currentTurnPlayerId === boardPlayerId;

  const canRoll =
    diceValue === null && playerRollBalance > 0 && playerHomeCount < 4;

  // View-only mode prevents all interactions
  const canActuallyRoll = isViewOnly
    ? false
    : mode === "free"
    ? canRoll
    : canRoll && isMyTurn;
  
  // Debug logging for dice roll conditions
  // console.log('[canRoll Debug]', {
  //   diceValue,
  //   playerRollBalance,
  //   playerHomeCount,
  //   isViewOnly,
  //   mode,
  //   isMyTurn,
  //   canRoll,
  //   canActuallyRoll,
  //   loggedInMrStats: loggedInMrStats ? { mrId: loggedInMrStats.mrId, balance: loggedInMrStats.currentDiceRollBalance } : null,
  // });

  const transformedPawnsGroupedPlayers = transformGroupedPlayers(
    pawnsGroupedByPlayer,
    myColor
  );
  const order = ["red", "green", "blue", "yellow"];
  const sortedPlayersStats = useMemo(() => {
    return [...playerStats].sort((a, b) => {
      const colorA =
        transformedPawnsGroupedPlayers[a.playerId]?.displayColor || "";
      const colorB =
        transformedPawnsGroupedPlayers[b.playerId]?.displayColor || "";
      return order.indexOf(colorA) - order.indexOf(colorB);
    });
  }, [playerStats, transformedPawnsGroupedPlayers]);

  const activePlayers = useMemo(() => {
    return sortedPlayersStats.map((player) => {
      // Check if this is the user's team and if there's no active player
      const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
      const isUserTeam = player.playerId === userFlmId;
      
      if (isUserTeam && noActivePlayer) {
        // Show "Player Awaiting" for user's team when no active player
        return {
          id: null,
          name: "Player Awaiting",
          color: player.color,
          isAwaiting: true,
        };
      }
      
      // Use teamActivePlayer if available, otherwise use player's activePlayer
      if (isUserTeam && teamActivePlayer) {
        return {
          id: teamActivePlayer.playerId,
          name: teamActivePlayer.playerName,
          color: player.color,
        };
      }
      
      return {
        id: player.activePlayer ? player.activePlayerId : player.playerId,
        name: player.activePlayer ? player.activePlayerName : player.playerName,
        color: player.color,
      };
    });
  }, [sortedPlayersStats, noActivePlayer, teamActivePlayer, user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto"></div>
          <p className="mt-4 text-white">Loading...</p>
        </div>
      </div>
    );
  }

  const handleEmergencyReset = () => {
    setDiceValue(null);
    skipRollEmitRef.current = false;
    lastRolledRef.current = null;
    moveInFlightRef.current.locked = false;
    moveInFlightRef.current.pawnId = null;
    if (moveInFlightRef.current.timeoutId) {
      clearTimeout(moveInFlightRef.current.timeoutId);
      moveInFlightRef.current.timeoutId = null;
    }

    // Clear all dice values
    setAllDiceValues([]);

    // Debug message - can be removed or converted to banner if needed
    // showBannerMessage("Frontend state reset!", 2000);
  };

  // Helper function to convert date to IST format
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

  // Use boardPlayerId (FLM ID) to find player stats, not user.id (MR ID)
  // This ensures we get the correct team stats for both MRs and FLMs
  const myPlayer = sortedPlayersStats.find((p) => p.playerId === boardPlayerId);
  const [p0, p1, p2] = formatTimeToParts(myPlayer?.lastMovedAt);

  const formatTeamName = (name) =>
    name ? name.replace(/([a-z])([A-Z])/g, "$1 $2") : "-";

  return (
    <div className="flex flex-col h-full gap-3 items-center justify-between">
      {/* Banner Container - Sticky below tabs to prevent UI movement */}
      <div className="w-full h-0 relative">
        {bannerMessage && (
          <div 
            className={`sticky top-[48px] left-0 right-0 bg-amber-500 text-amber-950 px-3 py-1 rounded-lg shadow-md flex items-center justify-between gap-2 transition-all duration-300 ease-in-out z-30 ${
              bannerVisible && !bannerExiting
                ? 'translate-x-0 opacity-100' 
                : bannerExiting
                ? 'translate-x-full opacity-0'
                : '-translate-x-full opacity-0'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="text-sm">🎲</span>
              <span className="text-xs font-medium">{bannerMessage}</span>
            </div>
          </div>
        )}
      </div>

      {/* Player Stats Cards*/}
      <div className="w-full py-2">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {sortedPlayersStats?.map((player, idx) => {
            const isOnline = onlinePlayers.some(
              (online) => online.playerId === player.playerId
            );
            const isYou = boardPlayerId === player.playerId;
            const hasWon =
              player.winPosition !== null && player.winPosition !== undefined;

            return (
              <div
                key={player.playerId}
                className={`relative rounded-lg p-2 shadow-md bg-linear-to-r from-[#bbbbbc] to-[#ffffff] 
                  ${
                    hasWon
                      ? "border-4 border-yellow-400 bg-yellow-50"
                      : isYou
                      ? "border-2 border-blue-500"
                      : isOnline
                      ? "border-2 border-green-500 bg-white"
                      : "border-3 border-gray-300"
                  }
                `}
              >
                {/* Winner Crown and Position */}
                {hasWon && (
                  <div className="absolute -top-2 -right-2 z-10 flex items-center gap-1 bg-yellow-400 border-2 border-white rounded-full px-2 py-0 shadow-lg">
                    <FaCrown className="text-yellow-600" size={14} />
                    <span className="text-xs font-bold text-yellow-800">
                      #{player.winPosition}
                    </span>
                  </div>
                )}

                {/* Online Status Indicator Dot */}
                {isOnline && !hasWon && !isYou && (
                  <div className="absolute -top-1 -right-1 z-10">
                    <span className="relative flex h-4 w-4">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-4 w-4 bg-green-500 border-2 border-white"></span>
                    </span>
                  </div>
                )}

                {isYou && !hasWon && (
                  <div className="absolute -top-1 -right-1 z-10">
                    <span className="relative flex">
                      <span className="rounded px-1 bg-blue-500 border-2 border-white text-[8px] text-white">
                        You
                      </span>
                    </span>
                  </div>
                )}

                <div className="absolute -top-2 right-1/2 translate-x-1/2 z-10">
                  <span className="bg-yellow-500 border-2 border-yellow-600 w-4 h-4 text-[10px] text-yellow-700 rounded-full flex items-center justify-center">
                    {player.rank}
                  </span>
                </div>

                <div className="flex items-center gap-1 w-full justify-between border-b border-gray-500">
                  <span className="text-[10px] font-semibold text-gray-600 w-16 leading-tight break-words">
                    {formatTeamName(player.teamName) || formatPlayerName(player.playerName)}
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
                    {player.moves + player.movesLost}
                  </span>
                  <span className="font-bold text-xs flex items-center">
                    <img
                      src="/gameAssets/moves.png"
                      alt="moves"
                      width={18}
                      height={18}
                    />
                    {player.moves}
                    {/* <span className="text-xl">{player.moves}</span> */}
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
                  {/* <span className="font-semibold flex items-center">
                    <img
                      src="/gameAssets/move-gain.png"
                      alt="gain"
                      width={18}
                      height={18}
                    />
                    {player.moves + player.movesLost}
                  </span> */}
                  <span className="font-semibold flex items-center">
                    <img
                      src="/gameAssets/move-loss.png"
                      alt="loss"
                      width={18}
                      height={18}
                    />
                    {player.movesLost}
                  </span>
                  <span className="font-semibold flex items-center">
                    <img
                      src={`/gameAssets/dice-${order[idx]}.png`}
                      alt="dice"
                      width={18}
                      height={18}
                    />
                    {/* Always show team currentDiceRollBalance (team-level stat, not individual MR balance) */}
                    {player.currentDiceRollBalance ?? 0}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="w-full">
        {/* <button
          onClick={handleEmergencyReset}
          className="fixed top-4 right-4 bg-red-600 text-white px-3 py-2 rounded z-50"
        >
          🔄 Reset State
        </button> */}
        <div className="flex justify-between items-end gap-1">
          {sortedPlayersStats.slice(0, 2).map((player, idx) => {
            const isOnline = onlinePlayers.some(
              (online) => online.playerId === player.playerId
            );
            // Find dice by teamId (FLM ID), not playerId (MR ID)
            // Dice rolls are stored per MR but displayed per team
            const dice = allDiceValues?.find(
              (d) => (d.playerId === player?.playerId || d.teamId === player?.playerId) && d.diceValue != null
            );
            const position = idx === 0 ? "topLeft" : "topRight";
            const playerStartedRolling = rollingPlayerId.includes(
              player.playerId
            );
            return (
              <div
                key={player.playerId}
                className={`relative flex-1 text-xs px-1 py-1 rounded-t flex items-center gap-1 justify-between
                    ${
                      isOnline
                        ? "border-2 border-green-500 bg-green-200 text-black"
                        : "bg-linear-to-r from-[#bbbbbc] to-[#ffffff] text-black"
                    }`}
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
                    src={`/teamLogo/${player?.teamName}.png`}

                    alt=""
                    width={30}
                    height={30}
                    className="31"
                  />
                )}
                {idx === 1 && (
                  <DiceForOther
                    diceValue={dice?.diceValue}
                    position={position}
                    playerStartedRolling={playerStartedRolling}
                  />
                )}
                {/* {player.teamName ? (
                  <div className="flex flex-col">
                    <span>{player.teamName.split(" ")[0]}</span>
                    <span>{player.teamName.split(" ")[1]}</span>
                  </div>
                ) : (
                  formatPlayerName(player.playerName)
                )} */}
                {/* Online Status Indicator Dot */}
                {isOnline && (
                  <div
                    className={`absolute ${
                      idx === 0 ? "-top-1 -left-1" : "-top-1 -right-1"
                    }  z-10`}
                  >
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 bg-green-500`}
                      ></span>
                    </span>
                  </div>
                )}
                {idx === 0 && (
                  <>
                    <DiceForOther
                      diceValue={dice?.diceValue}
                      position={position}
                      playerStartedRolling={playerStartedRolling}
                    />
                  </>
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
                    src={`/teamLogo/${player?.teamName}.png`}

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
        <BoardGrid
          myColor={myColor}
          pawnsGroupedByPlayer={transformedPawnsGroupedPlayers}
          diceValue={diceValue}
          onPawnClick={movePawn}
          turnState={turnState}
          turnSecondsLeft={turnSecondsLeft}
          activePlayers={activePlayers}
          socket={socketRef.current}
          isViewOnly={isViewOnly}
          onJoinAsActive={handleJoinAsActive}
          showBannerMessage={showBannerMessage}
        />
        <div className="flex justify-between items-start gap-1">
          {sortedPlayersStats.slice(2, 3).map((player, idx) => {
            return (
              <div
                key={player.playerId}
                className={`relative flex-1 text-xs px-1 py-1 rounded-b bg-linear-to-r from-[#bbbbbc] to-[#ffffff] text-black flex items-start justify-between gap-1`}
              >
                <div className="w-full pr-3">
                  <div className="flex items-center justify-between w-full border-b pb-0.5 border-gray-100">
                    <img
                      src= {`/teamLogo/${player?.teamName}.png`}
                      alt=""
                      width={30}
                      height={30}
                      className="rounded-full"
                    />
                    {/* {player.teamName ? (
                      <div className="flex flex-col">
                        <span>{player.teamName.split(" ")[0]}</span>
                        <span>{player.teamName.split(" ")[1]}</span>
                      </div>
                    ) : (
                      formatPlayerName(player.playerName)
                    )} */}
                  </div>
                  <span className="flex items-center justify-between gap-3">
                  <span className="flex items-center font-bold text-xs">
                      <img
                        src="/gameAssets/heart.png"
                        alt="hearts"
                        width={18}
                        height={18}
                        className="rounded-full"
                      />
                      {(() => {
                        const isLoggedInUsersTeam = player.playerId === boardPlayerId;
                        
                        if (!isLoggedInUsersTeam || user?.role !== 'MR') {
                          return player.hearts ?? 0;
                        }
                        
                        if (loggedInMrStats) {
                          const displayValue = loggedInMrStats.currentHeartBalance ?? 0;
                          // console.log('[Display Hearts] Logged-in MR Stats:', {
                          //   loggedInMrStats,
                          //   displayValue,
                          //   activePlayerId: player.activePlayerId
                          // });
                          return displayValue;
                        }
                        
                        return player.hearts ?? 0;
                      })()}
                    </span>
                    <span className="flex items-center font-bold text-xs">
                      <img
                        src="/gameAssets/moves.png"
                        alt=""
                        width={18}
                        height={18}
                        className="rounded-full"
                      />
                      {/* Always show logged-in MR's moves on THIS board only (board-specific, NOT lifetime moves), regardless of who is active */}
                      {(() => {
                        const isLoggedInUsersTeam = player.playerId === boardPlayerId;
                        
                        if (!isLoggedInUsersTeam || user?.role !== 'MR') {
                          // Not the logged-in user's team or not an MR - show team moves
                          return player.moves ?? 0;
                        }
                        
                        // Always show logged-in user's board-specific moves (mrBoardMoves is calculated from moveLogs filtered by boardId)
                        // This is NOT lifetime moves - it's only moves made on THIS specific board
                        if (loggedInMrStats) {
                          // mrBoardMoves is board-specific: calculated as SUM(actualMoves) FROM moveLogs WHERE playerId = ? AND boardId = ? AND role = 'MR'
                          const displayValue = loggedInMrStats.mrBoardMoves ?? 0;
                          // console.log('[Display Moves] Logged-in MR Stats (Board-Specific):', {
                          //   loggedInMrStats,
                          //   displayValue,
                          //   activePlayerId: player.activePlayerId,
                          //   boardId: boardId,
                          //   note: 'mrBoardMoves is board-specific, not lifetime moves'
                          // });
                          return displayValue;
                        }
                        
                        // Fallback to team moves
                        return player.moves ?? 0;
                      })()}
                    </span>
                    <span className="flex items-center font-bold text-xs">
                      <img
                        src="/gameAssets/dice-blue.png"
                        alt=""
                        width={18}
                        height={18}
                        className="rounded-full"
                      />
                      {/* Always show logged-in MR's dice roll balance, regardless of who is active */}
                      {(() => {
                        const isLoggedInUsersTeam = player.playerId === boardPlayerId;
                        
                        if (!isLoggedInUsersTeam || user?.role !== 'MR') {
                          // Not the logged-in user's team or not an MR - show team balance
                          return player.currentDiceRollBalance ?? 0;
                        }
                        
                        // Always show logged-in user's stats, regardless of who is active
                        if (loggedInMrStats) {
                          const displayValue = loggedInMrStats.currentDiceRollBalance ?? 0;
                          // console.log('[Display Dice Rolls] Logged-in MR Stats:', {
                          //   loggedInMrStats,
                          //   displayValue,
                          //   activePlayerId: player.activePlayerId
                          // });
                          return displayValue;
                        }
                        
                        // Fallback to team balance
                        return player.currentDiceRollBalance ?? 0;
                      })()}
                    </span>
                   
                  </span>
                      <span className="whitespace-nowrap text-[8px] text-gray-600 font-bold flex">
                    <p className="mr-1"></p> {p0} {p1}:{p2}
                  </span>
                </div>
                {/* Dice Section - Mobile Optimized */}
                <div className="flex items-center justify-center w-15 h-15 rounded bg-gray-200 shadow-2xl">
                  {(() => {
                    // Check if there's a dice value from allDiceValues for this player's team
                    // Only show dice for the current user's team (FLM ID)
                    const userFlmId = user?.role === "FLM" ? user?.id : user?.flmId;
                    const teamDice = allDiceValues?.find(
                      (d) => (d.playerId === userFlmId || d.teamId === userFlmId) && d.diceValue != null
                    );
                    // Use team dice value if available (from team member's roll), otherwise use local diceValue
                    // This ensures view-only users can see when their team member rolls
                    // But only show dice for the current user's team, not other teams
                    const displayDiceValue = (teamDice && (teamDice.playerId === userFlmId || teamDice.teamId === userFlmId) && teamDice.diceValue !== null && teamDice.diceValue !== undefined) 
                      ? teamDice.diceValue 
                      : diceValue;
                    // Disable if view-only OR not the active player OR no balance
                    const isDisabled = isViewOnly || !canActuallyRoll || playerRollBalance <= 0;
                    
                    return (
                      <Dice
                        disabled={isDisabled}
                        diceValue={displayDiceValue}
                        setDiceValue={(value) => {
                          // Additional balance check before setting dice value
                          if (value !== null && playerRollBalance <= 0) {
                            showBannerMessage("Insufficient dice rolls. Please upload to earn more.", 3000);
                            return;
                          }
                          setDiceValue(value);
                        }}
                      />
                    );
                  })()}
                </div>
              </div>
            );
          })}

          {sortedPlayersStats.slice(3, 4).map((player) => {
            const isOnline = onlinePlayers.some(
              (online) => online.playerId === player.playerId
            );
            // Find dice by teamId (FLM ID), not playerId (MR ID)
            // Dice rolls are stored per MR but displayed per team
            const dice = allDiceValues?.find(
              (d) => (d.playerId === player?.playerId || d.teamId === player?.playerId) && d.diceValue != null
            );
            const position = "bottomRight";
            const playerStartedRolling = rollingPlayerId.includes(
              player.playerId
            );
            return (
              <div
                key={player.playerId}
                className={`relative flex-1 text-xs px-1 py-1 rounded-b flex items-center justify-between gap-1
                    ${
                      isOnline
                        ? "border-2 border-green-500 bg-green-200 text-black"
                        : "bg-linear-to-r from-[#bbbbbc] to-[#ffffff] text-black"
                    }`}
              >
                {isOnline && (
                  <div className={`absolute -bottom-1 -right-1 z-10`}>
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 bg-green-500`}
                      ></span>
                    </span>
                  </div>
                )}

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
                  playerStartedRolling={playerStartedRolling}
                />
                {/* {player.teamName ? (
                  <div className="flex flex-col">
                    <span>{player.teamName.split(" ")[0]}</span>
                    <span>{player.teamName.split(" ")[1]}</span>
                  </div>
                ) : (
                  formatPlayerName(player.playerName)
                )} */}
                <img
                  src={`/teamLogo/${player?.teamName}.png`}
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
        <div className="w-full p-2 bg-black shadow-md mt-[-20px]">
          <div className="max-w-7xl mx-auto text-xs text-white">
            {startTime && <p>Start Date: {convertToIST(startTime)}</p>}
            {endTime && <p>End Date: {convertToIST(endTime)}</p>}
          </div>
        </div>
      )}

      {/*shivam*/}
            {!showChat && (
        <button
          onMouseDown={handleDragStart}
          onTouchStart={handleDragStart}
          style={getButtonStyle()}
          className={`${
            buttonPos.x === null ? "fixed bottom-18 right-4" : ""
          } bg-gradient-to-r from-[#6600cc] to-[#6633ff] text-white p-4 rounded-full shadow-2xl z-[9998] hover:scale-110 border-2 border-white cursor-move select-none active:scale-95`}
          title="Team Chat (Drag to Move)"
          draggable={false}
        >
          <FaComments size={24} />
        </button>
 
      )}
 
      {/* ✅ NEW: Chat Component */}
      {showChat && (
        <TeamChat
          socket={socketRef.current}
          boardId={boardId}
          playerId={user?.id}
          playerName={user?.mrName || user?.flmName || user?.name}
          teamId={myTeamId}
          onClose={() => setShowChat(false)}
        />
      )}
 
      {showLeaveModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-11/12 mx-4 animate-scale-in">
            {/* Icon */}
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
                <svg
                  className="w-8 h-8 text-red-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>
            </div>

            {/* Title */}
            <h3 className="text-xl font-bold text-gray-900 text-center mb-2">
              Leave Game?
            </h3>

            {/* Message */}
            <p className="text-gray-600 text-center mb-6">
              Are you sure you want to leave this game?
            </p>

            {/* Buttons */}
            <div className="flex gap-3">
              {/* Yes Button - Smaller */}
              <button
                onClick={handleLeave}
                className="flex-1 px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-medium rounded-lg transition-colors"
              >
                Yes, Leave
              </button>

              {/* No Button - Bigger & Highlighted */}
              <button
                onClick={handleStay}
                className="flex-[1.5] px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold rounded-lg shadow-lg transform hover:scale-105 transition-all"
              >
                No, Stay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GameBoard;
