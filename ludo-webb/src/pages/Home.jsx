import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { MdLocationOff, MdArrowForwardIos } from "react-icons/md";
import { FaStar, FaSearch, FaTimes } from "react-icons/fa";
import { FiLogOut } from "react-icons/fi";
// import { toast } from "react-toastify";
import toast from "react-hot-toast";
import ProfileModal from "../utils/ProfileModal";

import { FaCrown } from "react-icons/fa";
import { io } from "socket.io-client";

function formatISTDate(dateString) {
  // Dates are already stored in IST, so just parse and format
  const date = new Date(dateString);

  // Format as "DD Mon, YYYY"
  const day = date.getDate();
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month}, ${year}`;
}
const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5";

export default function ProfileCard() {
  const [user, setUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("active");
  const [boards, setBoards] = useState([]);
  const [last5Games, setLast5Games] = useState([]);
  const [loadingBoards, setLoadingBoards] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentBoardId, setCurrentBoardId] = useState(null);
  const navigate = useNavigate();
  const socketRef = useRef(null);
  const [isLoggedOut, setIsLoggedOut] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const userForStats = JSON.parse(localStorage.getItem("user"));

  useEffect(() => {
    fetchUserData();
  }, []);
  useEffect(() => {
    // Clear boards immediately when tab changes to prevent showing stale data
    setBoards([]);
    fetchBoards();
  }, [activeTab, user]);

  useEffect(() => {
    try {
      const currentBoard = JSON.parse(localStorage.getItem("currentBoard"));
      setCurrentBoardId(currentBoard?.boardId || null);
      console.log("hehhe", currentBoard.boardId);
    } catch (e) {
      console.error("Error reading currentBoard:", e);
    }
  }, []);

  const getFilteredBoards = (boardsList) => {
    if (!searchQuery.trim()) return boardsList;

    return boardsList.filter((board) => {
      return board.players?.some((player) =>
        player.teamName?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    });
  };

  const sortBoardsByCurrentFirst = (boardsList) => {
    if (!currentBoardId) return boardsList;

    console.log("Current Board ID:", currentBoardId, typeof currentBoardId);
    console.log(
      "Board IDs in list:",
      boardsList.map((b) => ({ id: b.id, type: typeof b.id }))
    );

    return [...boardsList].sort((a, b) => {
      // ✅ FIX: Convert both to numbers for comparison
      if (Number(a.id) === Number(currentBoardId)) return -1;
      if (Number(b.id) === Number(currentBoardId)) return 1;
      return 0;
    });
  };

  // // Set up socket for real-time updates on LIVE boards
  // useEffect(() => {
  //   if (activeTab !== "active" || !user) return;

  //   // Create socket connection
  //   const socket = io("http://192.168.1.5:4500", {
  //     autoConnect: true,
  //     reconnection: true,
  //   });
  //   socketRef.current = socket;

  //   // Join all LIVE board rooms when socket connects or boards change
  //   const joinBoardRooms = () => {
  //     if (socket.connected && boards.length > 0) {
  //       const boardIds = boards.map((b) => b.id).filter(Boolean);
  //       if (boardIds.length > 0) {
  //         socket.emit("joinBoardRooms", { boardIds });
  //       }
  //     }
  //   };

  //   // Listen for pawn moved events to update moves in real-time for ALL players on ALL boards
  //   const onPawnMoved = (data) => {
  //     // Handle the socket event data structure from movePawn
  //     // Structure: { data: { boardId, updatedPlayers, ... } }
  //     let boardId, updatedPlayers;

  //     if (data?.data) {
  //       boardId = data.data.boardId;
  //       updatedPlayers = data.data.updatedPlayers;
  //     } else {
  //       return;
  //     }

  //     if (!boardId || !updatedPlayers || updatedPlayers.length === 0) return;

  //     setBoards((prevBoards) => {
  //       return prevBoards.map((board) => {
  //         if (board.id === boardId) {
  //           // Update player moves from the socket event for ALL players
  //           const updatedPlayersMap = new Map();
  //           updatedPlayers.forEach((p) => {
  //             updatedPlayersMap.set(p.playerId, p);
  //           });

  //           const updatedBoardPlayers = board.players?.map((player) => {
  //             const updatedPlayer = updatedPlayersMap.get(player.playerId);
  //             if (updatedPlayer) {
  //               // Update moves from the socket event (moves come from pawns aggregation)
  //               return {
  //                 ...player,
  //                 moves: updatedPlayer.moves ?? player.moves,
  //                 movesLost: updatedPlayer.movesLost ?? player.movesLost,
  //               };
  //             }
  //             return player;
  //           });

  //           return {
  //             ...board,
  //             players: updatedBoardPlayers || board.players,
  //           };
  //         }
  //         return board;
  //       });
  //     });
  //   };

  //   // Join rooms when socket connects
  //   socket.on("connect", joinBoardRooms);

  //   // Join rooms when boards are loaded/updated
  //   if (socket.connected) {
  //     joinBoardRooms();
  //   }

  //   socket.on("pawnMoved", onPawnMoved);

  //   return () => {
  //     socket.off("connect", joinBoardRooms);
  //     socket.off("pawnMoved", onPawnMoved);
  //     socket.disconnect();
  //   };
  // }, [activeTab, user, boards]);

  useEffect(() => {
    if (!user) return;

    const socket = io(BASE_URL, {
      transports: ["websocket"],
      reconnection: true,
    });

    socketRef.current = socket;

    // ✅ HOME PAGE LIVE UPDATE LISTENER
    socket.on("boardSummaryUpdated", (payload) => {
      const { boardId, updatedPlayers, boardStatus } = payload;

      if (!boardId || !updatedPlayers?.length) return;

      setBoards((prevBoards) => {
        let updated = prevBoards.map((board) => {
          if (board.id !== boardId) return board;

          const map = new Map(updatedPlayers.map((p) => [p.playerId, p]));

          const newPlayers = board.players.map((player) => {
            const upd = map.get(player.playerId);
            return upd ? { ...player, ...upd } : player;
          });

          return {
            ...board,
            players: newPlayers,
            ...boardStatus, // ✅ winner/loser auto attach
          };
        });

        // ✅ If board finished → remove instantly from LIVE tab
        if (activeTab === "active") {
          updated = updated.filter((b) => !(b.winner3 && b.loser));
        }

        return updated;
      });
    });

    return () => {
      socket.off("boardSummaryUpdated");
      socket.disconnect();
    };
  }, [user, activeTab]);

  useEffect(() => {
    if (!userData) return;

    const playerId = userData?.mrId || userData?.flmId;
    const role = user?.role?.toLowerCase() || userData?.role?.toLowerCase(); // "mr" | "flm"

    let url = `${BASE_URL}/api/flm/getLast5GamesStats/${playerId}/${role}`;

    // ✅ If MR, pass flmId in query
    if (role === "mr") {
      url += `?flmId=${userData?.flmId}`;
    }

    axios
      .get(url)
      .then((res) => {
        if (res.data?.success) {
          // console.log("lastFIVEgamesssssssssssssssssssssssssssssssssssssssssssssssssssssss",res.data.data)
          setLast5Games(res.data.data || []);
        }
      })
      .catch((err) => {
        console.error("Last 5 games fetch error:", err);
      });
  }, [userData, user]);

  // const fetchUserData = async () => {
  //   try {

  //     setError(null);        // ✅ reset error
  //     setLoading(true);     // ✅ show loader again
  //     const localUser = JSON.parse(localStorage.getItem("user"));
  //     if (!localUser || !localUser?.id) {
  //       setError("User not found in localStorage");
  //       setLoading(false);
  //       return;
  //     }
  //     setUser(localUser);
  //     let response;
  //     if (localUser?.role === "FLM") {
  //       response = await axios.post("http://192.168.1.5:4500/api/flm/details", {
  //         flmId: localUser?.id,
  //       });
  //     } else {
  //       response = await axios.post("http://192.168.1.5:4500/api/mr/details", {
  //         mrId: localUser?.id,
  //       });
  //     }
  //     if (response.data.success) {
  //       const data = response.data.data;
  //       // Add role to userData for easier access
  //       if (data && !data.role) {
  //         data.role = localUser?.role;
  //       }
  //       setUserData(data);
  //     } else {
  //       setError("Failed to fetch user data");
  //     }
  //   } catch (err) {
  //     setError(
  //       "Error fetching data: " + (err.response?.data?.message || err.message)
  //     );
  //   } finally {
  //     setLoading(false);
  //   }
  // };

  const getRandomTeamLogo = () => {
    const availableLogos = [
      "CuttackGladiators",
      "ChennaiSuperstars",
      "BhopalTitans",
      "BangaloreIndians",
      "AndhraBlasters",
      "RanchiDaredevils",
      "RajasthanStormers",
      "RaipurChallengers",
      "PunjabGiants",
      "PuneWarriors",
    ];

    return availableLogos[Math.floor(Math.random() * availableLogos.length)];
  };

  const fetchUserData = async () => {
    try {
      setError(null);
      setIsLoggedOut(false);
      setLoading(true);

      const localUser = JSON.parse(localStorage.getItem("user"));

      if (!localUser || !localUser?.id) {
        setIsLoggedOut(true);
        setError("User logged out, login again");
        setLoading(false);
        return;
      }

      setUser(localUser);

      let response;
      if (localUser.role === "FLM") {
        response = await axios.post(`${BASE_URL}/api/flm/details`, {
          flmId: localUser.id,
        });
      } else {
        response = await axios.post(`${BASE_URL}/api/mr/details`, {
          mrId: localUser.id,
        });
      }

      if (response.data.success) {
        const data = response.data.data;
        data.role = localUser.role;
        setUserData(data);
      } else {
        setError("Failed to fetch user data");
      }
    } catch (err) {
      setError(
        "Error fetching data: " + (err.response?.data?.message || err.message)
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchBoards = async () => {
    try {
      if (!user || !user?.adminId) {
        return;
      }
      setLoadingBoards(true);
      const response = await axios.post(`${BASE_URL}/api/flm/boards/status`, {
        creatorId: user?.adminId,
        status: activeTab?.toLowerCase(),
      });
      if (response.data.success) {
        // Backend now handles all filtering by dates, no need for frontend filtering
        setBoards(response.data.data || []);
      } else {
        setError("Failed to fetch boards");
      }
    } catch (err) {
      setError(
        "Error fetching boards: " + (err.response?.data?.message || err.message)
      );
    } finally {
      setLoadingBoards(false);
    }
  };

  const handleCardClick = () => {
    if (userData) {
      navigate("/profile", { state: { userData } });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-green-50 via-yellow-50 to-blue-50 pb-20">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-green-50 via-yellow-50 to-blue-50 pb-20">
        <div className="text-center text-red-500">
          <p>{error}</p>
          {/* <button
            onClick={fetchUserData}
            className="mt-4 bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600"
          >
            Retry
          </button> */}
          <button
            onClick={() => {
              if (isLoggedOut) {
                navigate("/"); // 🔁 go to login
              } else {
                fetchUserData(); // 🔄 retry same page
              }
            }}
            disabled={loading}
            className={`mt-4 px-4 py-2 rounded-lg text-white
    ${loading ? "bg-gray-400" : "bg-blue-500 hover:bg-blue-600"}
  `}
          >
            {isLoggedOut ? "Go to Login" : loading ? "Retrying..." : "Retry"}
          </button>

          {/* <button
            onClick={fetchUserData}
            disabled={loading}
            className={`mt-4 px-4 py-2 rounded-lg text-white
    ${loading ? "bg-gray-400" : "bg-blue-500 hover:bg-blue-600"}
  `}
          >
            {loading ? "Retrying..." : "Retry"}
          </button> */}
        </div>
      </div>
    );
  }

  if (!userData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-green-50 via-yellow-50 to-blue-50 pb-20">
        <div className="text-center text-gray-600">
          <p>No user data available</p>
        </div>
      </div>
    );
  }

  return (
    // <div className="min-h-screen flex items-start justify-center bg-linear-to-br from-green-50 via-yellow-50 to-blue-50 px-3 py-3">
    <div
      className="min-h-screen flex items-start justify-center bg-linear-to-br px-1 py-1 pb-20"
      style={{ backgroundImage: "url('/newAssets/bgMain.png')" }}
    >
      <div
        className="w-full max-w-2xl space-y-2 flex flex-col"
        style={{ minHeight: "calc(100vh - 80px)" }}
      >
        {/* Player Profile Card */}
        <div
          className="relative w-full rounded-xl shadow-md bg-[#000078] px-4 sm:px-8 py-4  cursor-pointer transform transition-transform hover:scale-105 hover:shadow-2xl"
          // onClick={handleCardClick}
        >
          {/* Logout Button (Top Left with Toast Confirmation) */}
          {/* <button
            onClick={() => {
              const toastId = toast.custom(
                (t) => (
                  <div className="flex flex-col items-center text-center gap-3 bg-white p-4 rounded-xl shadow-lg border">
                    <p className="font-semibold text-gray-800">
                      Are you sure you want to logout?
                    </p>

                    <div className="flex gap-3">
                      <button
                        onClick={() => {
                          localStorage.clear();

                          toast.dismiss(t.id);

                          window.location.href = "/";
                        }}
                        className="bg-red-500 hover:bg-red-600 text-white text-xs px-4 py-1.5 rounded-full"
                      >
                        Logout
                      </button>

                      <button
                        onClick={() => toast.dismiss(t.id)}
                        className="bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs px-4 py-1.5 rounded-full"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ),
                {
                  duration: Infinity, // ✅ stays until user clicks

                  position: "top-center",
                }
              );
            }}
            className="absolute top-1 left-1 flex items-center gap-1 bg-yellow-500 hover:bg-red-600 text-white text-[9px] font-semibold px-2 py-1.5 rounded-full shadow-md transition-all"
          >
            <FiLogOut className="w-3 h-3" />
          </button> */}

          {/* Team Logo / Team Name (Top Right with Auto Fallback) */}
          <div className="absolute top-3 right-3">
            {userData?.teamName && (
              <img
                src={`/teamLogo/${userData.teamName}.png`}
                alt="team logo"
                className="w-18 h-18 object-cover"
                onError={(e) => {
                  e.target.style.display = "none";
                  const fallback =
                    document.getElementById("team-name-fallback");
                  if (fallback) fallback.style.display = "inline-block";
                }}
              />
            )}

            {/* {userData?.teamName && (
              <img
                src={`/teamLogo/${getRandomTeamLogo()}.png`}
                alt={userData?.teamName || "Team"}
                className="w-18 h-18 object-cover"
                onError={(e) => {
                  e.target.style.display = "none";
                }}
              />
            )} */}

            {/* Fallback Team Name (Hidden by default) */}
            {/* <span
              id="team-name-fallback"
              className="hidden bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 text-slate-700 shadow-inner shadow-indigo-200 text-black text-[10px] font-semibold px-3 py-1 rounded-full shadow-md"
            >
              {userData?.teamName}
            </span> */}
          </div>

          <div className="flex justify-between items-start">
            <div className="flex items-center gap-4 flex-row">
              {/* Profile picture */}
              <img
                src={
                  userData.profileImage
                    ? `http://192.168.1.5:4500/profileImage/${userData.profileImage}`
                    : "/profile.jpg"
                }
                alt="profile"
                // onClick={() => setShowProfileModal(true)}
                                onClick={() => navigate("/profile")}
 
                className="w-14 h-14 rounded-full border-4 border-[#6362c5] shadow-lg object-cover cursor-pointer hover:opacity-80 transition-opacity"
              />

              {/* {showProfileModal && (
                <ProfileModal
                  user={userForStats}
                  onClose={() => setShowProfileModal(false)}
                  onUpdateProfile={() => {
                    // Refresh user data if needed
                    window.location.reload();
                  }}
                />
              )} */}

              {/* Name & ID */}
              <div className="flex flex-col flex-1 min-w-0">
                <span className="text-base font-semibold text-white truncate">
                  {userData.flmName || userData.mrName}
                </span>

                <span className="text-[9px] sm:text-xs text-white">
                  {user.role}
                </span>

                <span className="text-[9px] sm:text-xs max-w-max text-white">
                  {user?.role === "MR"
                    ? userData?.mrId
                    : userData?.flmId || userData?.mrId}
                </span>

                <span className="text-[10px] sm:text-xs text-white">
                  HQ: {userData?.hq}
                </span>

                <span className="text-[10px] sm:text-xs text-white">
                  Region: {userData?.region}
                </span>

                <span className="text-[10px] sm:text-xs text-white">
                  Zone: {userData?.zone}
                </span>

                {user?.role === "MR" && (
                  <span className="text-[9px] sm:text-xs max-w-max text-white">
                    Manager ID: {userData?.flmId}
                  </span>
                )}
              </div>
            </div>
            {/* <MdArrowForwardIos className="text-gray-400 mt-2" /> */}
          </div>
          {/* Stats row */}
          <div className="flex gap-2 items-right justify-between font-semibold text-white text-[10px] mt-2 select-none">
            <span className="flex items-center gap-1 ml-40">
              {/* <FaStar color="yellow" className="w-4 h-4" />{" "} */}
              <img
                src="/gameAssets/Coin-homepage.png"
                alt="points"
                width={15}
              />{" "}
              <span className="font-medium text">{userData.points || 0}</span>
            </span>
            {/* <span className="flex items-center gap-1">
              <img src="/gameAssets/heart.png" alt="hearts" width={22} />{" "}
              <span className="font-medium">{userData.hearts || 0}</span>
            </span>
            <span className="flex items-center gap-1">
              <img src="/icons/Asset6.png" alt="roll" width={22} />{" "}
              <span className="font-medium">
                {user?.role === "MR"
                  ? userData.diceRollBalance || 0
                  : userData.currentDiceRollBalance || 0}
              </span>
            </span> */}

            <>
              <span className="flex items-center gap-1">
                <img src="/gameAssets/moves.png" alt="moves" width={22} />{" "}
                <span className="font-medium">
                  {userData.currentMoveBalance || 0}
                </span>
              </span>
             
            </>
          </div>
          {/* ✅ Last 5 Matches Section */}
          {last5Games.length > 0 && (
            <div className="mt-1 rounded-xl shadow-xs p-2">
              {/* ✅ Title LEFT | Matches RIGHT (Same Line) */}
              <div className="flex items-center ml-[-6px] gap-3">
                <h3 className="text-sm text-white">Last 5 Games:</h3>

                {/* ✅ Matches Display on the RIGHT */}
                <div className="flex gap-3">
                  {last5Games.slice(0, 5).map((match, index) => (
                    <div
                      key={match.boardId || index}
                      className="relative flex flex-col items-center"
                    >
                      {/* Crown + Rank */}
                      {match.playerRank && (
                        <div className="absolute -top-3 flex items-center bg-yellow-100 px-1 py-0.5 rounded-full shadow z-10">
                          <FaCrown className="text-yellow-600" size={12} />
                          <span className="text-[10px] font-bold text-yellow-800 ml-1">
                            #{match.playerRank}
                          </span>
                        </div>
                      )}

                      {/* Green Circle With Moves */}
                      <div className="w-7 h-7 text-[10px] font-bold rounded-full bg-[#6362c5] text-white flex items-center justify-center shadow-md">
                        {match.moves || 0}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ✅ MR Access Management Section (Only for FLMs) */}
        {/* {user?.role === "FLM" && (
          <div className="w-full rounded-xl shadow-md bg-white px-3 sm:px-4 py-3 border border-blue-200">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-800">
                MR Access Management
              </h3>
              <button
                onClick={() => navigate("/mr-access")}
                className="bg-blue-500 hover:bg-blue-600 text-white text-xs px-3 py-1.5 rounded-full font-semibold shadow-lg"
              >
                Manage
              </button>
            </div>
          </div>
        )} */}

        {/* ✅ Last 5 Matches Section */}

        {/* Tabs Section */}
          <div className="w-full flex flex-col flex-1 min-h-0">
          {/* ✅ Tabs with Search Icon */}
          <div className="mx-0 mt-0 p-1.5 bg-[#000078] rounded-2xl shadow-inner flex items-center justify-between gap-2 flex-shrink-0">
            <div className="flex items-center gap-2 flex-1">
              {[
                { key: "active", label: "LIVE", color: "green" },
                { key: "upcoming", label: "UPCOMING", color: "blue" },
                { key: "finished", label: "PREVIOUS", color: "yellow" },
              ].map((tab) => {
                const isActive = activeTab === tab.key;

                const activeColors = {
                  green:
                    "bg-gradient-to-l from-[#5368de] to-[#000078] text-white",
                  blue: "bg-gradient-to-l from-[#5368de] to-[#000078] text-white",
                  yellow:
                    "bg-gradient-to-l from-[#5368de] to-[#000078] text-white",
                }[tab.color];

                return (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`
                      flex-1 text-center px-3 py-1.5 text-[11px] font-bold rounded-full transition-all
                      ${
                        isActive
                          ? `${activeColors} shadow-md`
                          : "bg-[#000078] text-gray-400 shadow-sm hover:bg-gray-100"
                      }
                    `}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* ✅ Search Icon - Shows for ALL tabs */}
            <button
              onClick={() => {
                setIsSearchOpen(!isSearchOpen);
                if (isSearchOpen) setSearchQuery("");
              }}
              className="p-2 rounded-full bg-gradient-to-l from-[#5368de] to-[#000078] text-white hover:opacity-80 transition-all"
            >
              {isSearchOpen ? <FaTimes size={14} /> : <FaSearch size={14} />}
            </button>
          </div>

          {/* ✅ Search Bar - Shows for ALL tabs when open */}
          {isSearchOpen && (
            <div className="mx-0 mt-2 p-2 bg-[#000078] rounded-xl">
              <input
                type="text"
                placeholder="Search by team name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white text-gray-800 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#5368de]"
                autoFocus
              />
            </div>
          )}

          {/* Tab Content Area */}
          <div className="mx-0 -mt-0 flex-1 bg-[#3d3cab] p-1 overflow-y-auto rounded-xl mt-1 pb-15 min-h-0">
            {activeTab === "active" && (
              <div>
                {loadingBoards ? (
                  <div className="text-center py-6">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500 mx-auto"></div>
                    <p className="text-gray-400 italic text-xs mt-2">
                      Loading...
                    </p>
                  </div>
                ) : (() => {
                    const sortedBoards = sortBoardsByCurrentFirst(boards);
                    const filteredBoards = getFilteredBoards(sortedBoards);

                    return filteredBoards.length === 0 ? (
                      <div className="text-center py-6">
                        <div className="text-gray-400 text-3xl mb-1">
                          {searchQuery ? "🔍" : "🎲"}
                        </div>
                        <p className="text-gray-400 italic text-xs">
                          {searchQuery
                            ? `No games found for "${searchQuery}"`
                            : "No live games at the moment"}
                        </p>
                      </div>
                    ) : (
                      <ul className="space-y-3">
                        {filteredBoards.map((game) => {
                          const sortedPlayers = [...(game.players || [])].sort(
                            (a, b) => (b.moves || 0) - (a.moves || 0)
                          );

                          const leftSide = sortedPlayers.slice(0, 2);
                          const rightSide = sortedPlayers.slice(2, 4);

                          const isCurrentBoard =
                            Number(game.id) === Number(currentBoardId);

                          return (
                            <li
                              key={game.id}
                              className={`relative w-full rounded-lg px-1 py-4 mt-1 shadow-sm ${
                                isCurrentBoard
                                  ? "bg-gradient-to-r from-[#5368de] to-[#4ca39c] ring-2 ring-yellow-400"
                                  : "bg-gradient-to-r from-[#0a1f5c] to-[#1a2f7c]"
                              }`}
                            >
                              {isCurrentBoard && (
                                <div className="absolute -top-2 left-1/2 -translate-x-1/2 bg-yellow-400 text-gray-900 text-[9px] font-bold px-2 py-0.5 rounded-full shadow-md z-10">
                                  My BOARD
                                </div>
                              )}

                              <div className="flex justify-between text-[10px] text-white mb-1 font-medium">
                                <span>
                                  {formatISTDate(game.startTime)} →{" "}
                                  {formatISTDate(game.endTime)}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[9px] shadow text-white">
                                  #{game.id}
                                </span>
                              </div>

                              <div className="bg-gradient-to-br p-1">
                                <div className="grid grid-cols-4 gap-1">
                                  {[
                                    leftSide[0],
                                    leftSide[1],
                                    rightSide[0],
                                    rightSide[1],
                                  ].map((player, i) => (
                                    <div
                                      key={`${game.id}-${player?.playerId}-${i}`}
                                      className="flex flex-col items-center relative"
                                    >
                                      {/* Crown + Rank (similar to last 5 games) */}
                                      {player?.rank && (
                                        <div className="absolute -top-2 flex items-center bg-yellow-100 px-1 py-0.5 rounded-full shadow z-10">
                                          <FaCrown className="text-yellow-600" size={10} />
                                          <span className="text-[8px] font-bold text-yellow-800 ml-0.5">
                                            #{player.rank}
                                          </span>
                                        </div>
                                      )}
                                      <div className="relative w-20 h-20 p-1">
                                        <img
                                          src={`/teamLogo/${player?.teamName}.png`}
                                          alt={player?.teamName || "Team"}
                                          className="w-full h-full object-cover"
                                          onError={(e) => {
                                            e.target.style.display = "none";
                                          }}
                                        />

                                      </div>
                                      <div className="text-xs text-[#ff5cff] mt-[-5px]">
                                        {player?.moves}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <div className="absolute inset-0 grid grid-cols-4 pointer-events-none items-center">
                                  <div className="border-r-2 h-20 border-[#6362c5]"></div>
                                  <div className="border-r-2 h-20 border-[#6362c5]"></div>
                                  <div className="border-r-2 h-20 border-[#6362c5]"></div>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    );
                  })()}
              </div>
            )}

            {activeTab === "upcoming" && (
              <div>
                {loadingBoards ? (
                  <div className="text-center py-6">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
                    <p className="text-gray-400 italic text-xs mt-2">
                      Loading...
                    </p>
                  </div>
                ) : (() => {
                   const filteredBoards = getFilteredBoards(boards).slice().reverse();

                    return filteredBoards.length === 0 ? (
                      <div className="text-center py-6">
                        <div className="text-gray-400 text-3xl mb-1">
                          {searchQuery ? "🔍" : "📅"}
                        </div>
                        <p className="text-gray-400 italic text-xs">
                          {searchQuery
                            ? `No games found for "${searchQuery}"`
                            : "No upcoming games scheduled"}
                        </p>
                      </div>
                    ) : (
                      <ul className="space-y-3">
                        {filteredBoards.map((game) => {
                          const sortedPlayers = [...(game.players || [])].sort(
                            (a, b) => (b.moves || 0) - (a.moves || 0)
                          );

                          const leftSide = sortedPlayers.slice(0, 2);
                          const rightSide = sortedPlayers.slice(2, 4);

                          return (
                            <li
                              key={game.id}
                              className="relative w-full rounded-lg px-1 py-4 
                    bg-gradient-to-r from-[#0a1f5c] to-[#1a2f7c] shadow-sm"
                            >
                              <div className="flex justify-between text-[10px] text-white mb-1 font-medium">
                                <span>
                                  {formatISTDate(game.startTime)} →{" "}
                                  {formatISTDate(game.endTime)}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[9px] shadow text-white">
                                  #{game.id}
                                </span>
                              </div>

                              <div className="bg-gradient-to-br p-1 relative">
                                <div className="grid grid-cols-4 gap-1">
                                  {[
                                    leftSide[0],
                                    leftSide[1],
                                    rightSide[0],
                                    rightSide[1],
                                  ].map((player, i) => (
                                    <div
                                      key={`${game.id}-${player?.playerId}-${i}`}
                                      className="flex flex-col items-center"
                                    >
                                      <div className="relative w-20 h-20 p-1">
                                        <img
                                          src={`/teamLogo/${player?.teamName}.png`}
                                          alt={player?.teamName || "Team"}
                                          className="w-full h-full object-cover"
                                          onError={(e) => {
                                            e.target.style.display = "none";
                                          }}
                                        />
                                      </div>

                                      <div className="text-xs text-[#ff5cff] mt-[-5px]">
                                        {player?.moves || 0}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <div className="absolute inset-0 grid grid-cols-4 pointer-events-none items-center">
                                  <div className="border-r-2 h-20 border-[#6362c5]" />
                                  <div className="border-r-2 h-20 border-[#6362c5]" />
                                  <div className="border-r-2 h-20 border-[#6362c5]" />
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    );
                  })()}
              </div>
            )}

            {activeTab === "finished" && (
              <div>
                {loadingBoards ? (
                  <div className="text-center py-6">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-yellow-500 mx-auto"></div>
                    <p className="text-gray-400 italic text-xs mt-2">
                      Loading...
                    </p>
                  </div>
                ) : (() => {
                    const filteredBoards = getFilteredBoards(boards);

                    return filteredBoards.length === 0 ? (
                      <div className="text-center py-6">
                        <div className="text-gray-400 text-3xl mb-1">
                          {searchQuery ? "🔍" : "🏆"}
                        </div>
                        <p className="text-gray-400 italic text-xs">
                          {searchQuery
                            ? `No games found for "${searchQuery}"`
                            : "No previous games to show"}
                        </p>
                      </div>
                    ) : (
                      <ul className="space-y-3">
                        {filteredBoards.map((game) => {
                          const sortedPlayers = [...(game.players || [])].sort(
                            (a, b) => (b.moves || 0) - (a.moves || 0)
                          );

                          const leftSide = sortedPlayers.slice(0, 2);
                          const rightSide = sortedPlayers.slice(2, 4);

                          return (
                            <li
                              key={game.id}
                              className="relative w-full rounded-lg px-1 py-4
                    bg-gradient-to-r from-[#0a1f5c] to-[#1a2f7c] shadow-sm"
                            >
                              <div className="flex justify-between text-[10px] text-white mb-1 font-medium">
                                <span>
                                  {formatISTDate(game.startTime)} →{" "}
                                  {formatISTDate(game.endTime)}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[9px] shadow text-white">
                                  #{game.id}
                                </span>
                              </div>

                              <div className="bg-gradient-to-br p-1 relative">
                                <div className="grid grid-cols-4 gap-1">
                                  {[
                                    leftSide[0],
                                    leftSide[1],
                                    rightSide[0],
                                    rightSide[1],
                                  ].map((player, i) => (
                                    <div
                                      key={`${game.id}-${player?.playerId}-${i}`}
                                      className="flex flex-col items-center relative"
                                    >
                                      {/* Crown + Rank (similar to last 5 games) */}
                                      {player?.rank && (
                                        <div className="absolute -top-2 flex items-center bg-yellow-100 px-1 py-0.5 rounded-full shadow z-10">
                                          <FaCrown className="text-yellow-600" size={10} />
                                          <span className="text-[8px] font-bold text-yellow-800 ml-0.5">
                                            #{player.rank}
                                          </span>
                                        </div>
                                      )}

                                      <div className="relative w-20 h-20 p-1">
                                        <img
                                          // src={`/teamLogo/${getRandomTeamLogo()}.png`}
                                          src={`/teamLogo/${player?.teamName}.png`}
                                          alt={player?.teamName || "Team"}
                                          className="w-full h-full object-cover"
                                          onError={(e) => {
                                            e.target.style.display = "none";
                                          }}
                                        />
                                      </div>

                                      <div className="text-xs text-[#ff5cff] mt-[-5px]">
                                        {player?.moves || 0}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <div className="absolute inset-0 grid grid-cols-4 pointer-events-none items-center">
                                  <div className="border-r-2 h-20 border-[#6362c5]" />
                                  <div className="border-r-2 h-20 border-[#6362c5]" />
                                  <div className="border-r-2 h-20 border-[#6362c5]" />
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    );
                  })()}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
