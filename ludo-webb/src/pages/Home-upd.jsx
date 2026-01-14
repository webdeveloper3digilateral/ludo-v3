import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { MdLocationOff, MdArrowForwardIos } from "react-icons/md";
import { FaStar } from "react-icons/fa";
import { FiLogOut } from "react-icons/fi";
// import { toast } from "react-toastify";
import toast from "react-hot-toast";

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
const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";

export default function ProfileCard() {
  const [user, setUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("active");
  const [boards, setBoards] = useState([]);
  const [last5Games, setLast5Games] = useState([]);
  const [loadingBoards, setLoadingBoards] = useState(false);
  const navigate = useNavigate();
  const socketRef = useRef(null);
  const [isLoggedOut, setIsLoggedOut] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTeam, setSelectedTeam] = useState("");

  useEffect(() => {
    fetchUserData();
  }, []);
  useEffect(() => {
    // Clear boards immediately when tab changes to prevent showing stale data
    setBoards([]);
    fetchBoards();
  }, [activeTab, user]);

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
        response = await axios.post(
          `${BASE_URL}/api/flm/details`,
          { flmId: localUser.id }
        );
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

  const getLoggedInPlayerId = () => {
    if (!user || !userData) return null;

    return user.role === "MR"
      ? userData.mrId
      : userData.flmId;
  };

  const prioritizeUserLiveBoard = (boardsList) => {
    const loggedInPlayerId = getLoggedInPlayerId();
    if (!loggedInPlayerId) return boardsList;

    const userBoardIndex = boardsList.findIndex((board) =>
      board.players?.some(
        (p) => p.playerId === loggedInPlayerId
      )
    );

    // If user's team not in any live board → return as-is
    if (userBoardIndex === -1) return boardsList;

    // Move user's board to top
    const userBoard = boardsList[userBoardIndex];
    const remainingBoards = boardsList.filter(
      (_, idx) => idx !== userBoardIndex
    );

    return [userBoard, ...remainingBoards];
  };

  useEffect(() => {
    if (
      activeTab !== "active" ||
      !userData ||
      !boards.length
    ) {
      return;
    }

    const reordered = prioritizeUserLiveBoard(boards);

    // Only update if order actually changed (avoid loops)
    const changed =
      reordered.length &&
      reordered[0]?.id !== boards[0]?.id;

    if (changed) {
      setBoards(reordered);
    }
  }, [userData, activeTab, boards]);


  const fetchBoards = async () => {
    try {
      if (!user || !user?.adminId) {
        return;
      }
      setLoadingBoards(true);
      const response = await axios.post(
        `${BASE_URL}/api/flm/boards/status`,
        {
          creatorId: user?.adminId,
          status: activeTab?.toLowerCase(),
        }
      );
      if (response.data.success) {
        // Backend now handles all filtering by dates, no need for frontend filtering
        setBoards(response.data.data || []);
      }
      else {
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

  // Get unique team names from boards
  const getUniqueTeams = () => {
    const teams = new Set();
    boards.forEach((board) => {
      board.players?.forEach((player) => {
        if (player?.teamName) {
          teams.add(player.teamName);
        }
      });
    });
    return Array.from(teams).sort();
  };

  // Filter boards based on search query and selected team
  const filteredBoards = boards.filter((board) => {
    // Filter by search query (search in team names)
    const matchesSearch = searchQuery === "" ||
      board.players?.some((player) =>
        player?.teamName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        player?.playerName?.toLowerCase().includes(searchQuery.toLowerCase())
      );

    // Filter by selected team
    const matchesTeam = selectedTeam === "" ||
      board.players?.some((player) => player?.teamName === selectedTeam);

    return matchesSearch && matchesTeam;
  });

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
    <div className="min-h-screen flex items-start justify-center bg-linear-to-br from-green-50 via-yellow-50 to-blue-50 px-1 py-1 pb-20">
      <div
        className="w-full max-w-2xl space-y-2 flex flex-col"
        style={{ minHeight: "calc(100vh - 80px)" }}
      >
        {/* Player Profile Card */}
        <div
          className="relative w-full rounded-xl shadow-md bg-white px-3 sm:px-8 py-3 border-t-4 border-yellow-400 cursor-pointer transform transition-transform hover:scale-105 hover:shadow-2xl"
        // onClick={handleCardClick}
        >
          {/* Logout Button (Top Left with Toast Confirmation) */}
          <button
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
          </button>

          {/* Team Logo / Team Name (Top Right with Auto Fallback) */}
          <div className="absolute top-3 right-3">
            {userData?.teamName && (
              <img
                src={`/teamLogo/${userData.teamName}.png`}
                alt="team logo"
                className="w-7 h-10 rounded-full object-cover border-2 border-white shadow-md bg-white"
                onError={(e) => {
                  e.target.style.display = "none";
                  const fallback =
                    document.getElementById("team-name-fallback");
                  if (fallback) fallback.style.display = "inline-block";
                }}
              />
            )}

            {/* Fallback Team Name (Hidden by default) */}
            <span
              id="team-name-fallback"
              className="hidden bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 text-slate-700 shadow-inner shadow-indigo-200 text-black text-[10px] font-semibold px-3 py-1 rounded-full shadow-md"
            >
              {userData?.teamName}
            </span>
          </div>

          <div className="flex justify-between items-start">
            <div className="flex items-center gap-4 flex-row">
              {/* Profile picture */}
              <img
                src="/profile.jpg"
                alt="profile"
                className="w-14 h-14 rounded-full border-4 border-blue-400 shadow-lg object-cover"
              />
              {/* Name & ID */}
              <div className="flex flex-col flex-1 min-w-0">
                <span className="text-base font-semibold text-gray-900 truncate">
                  {userData.flmName || userData.mrName}
                </span>

                <span className="text-[9px] sm:text-xs text-gray-600">
                  {user.role}
                </span>

                <span className="text-[9px] sm:text-xs max-w-max text-gray-600">
                  {user?.role === "MR"
                    ? userData?.mrId
                    : userData?.flmId || userData?.mrId}
                </span>

                <span className="text-[10px] sm:text-xs text-gray-500">
                  HQ: {userData?.hq}
                </span>

                <span className="text-[10px] sm:text-xs text-gray-500">
                  Region: {userData?.region}
                </span>

                <span className="text-[10px] sm:text-xs text-gray-500">
                  Zone: {userData?.zone}
                </span>

                {user?.role === "MR" && (
                  <span className="text-[9px] sm:text-xs max-w-max text-gray-600">
                    Manager ID: {userData?.flmId}
                  </span>
                )}
              </div>
            </div>
            {/* <MdArrowForwardIos className="text-gray-400 mt-2" /> */}
          </div>
          {/* Stats row */}
          <div className="flex gap-2 items-center justify-between font-semibold text-gray-700 text-[10px] mt-2 select-none">
            <span className="flex items-center gap-1">
              {/* <FaStar color="yellow" className="w-4 h-4" />{" "} */}
              <img src="/gameAssets/Coin-homepage.png" alt="points" width={15} />{" "}
              <span className="font-medium">{userData.points || 0}</span>
            </span>
            <span className="flex items-center gap-1">
              <img src="/gameAssets/heart.png" alt="hearts" width={22} />{" "}
              <span className="font-medium">{userData.hearts || 0}</span>
            </span>
            <span className="flex items-center gap-1">
              <img src="/gameAssets/dice-blue.png" alt="roll" width={22} />{" "}
              <span className="font-medium">
                {user?.role === "MR"
                  ? userData.diceRollBalance || 0
                  : userData.currentDiceRollBalance || 0}
              </span>
            </span>
            {user.role === "FLM" && (
              <>
                <span className="flex items-center gap-1">
                  <img src="/gameAssets/moves.png" alt="moves" width={22} />{" "}
                  <span className="font-medium">
                    {userData.currentMoveBalance || 0}
                  </span>
                </span>
                <span className="flex items-center gap-1">
                  <img src="/gameAssets/kill.png" alt="kills" width={20} />{" "}
                  {/* <MdLocationOff color="red" className="w-4 h-4" /> */}
                  <span className="font-medium">{userData.kills || 0}</span>
                </span>
              </>
            )}
          </div>
          {/* ✅ Last 5 Matches Section */}
          {last5Games.length > 0 && (
            <div className="mt-1 bg-white rounded-xl shadow-xs p-2">
              {/* ✅ Title LEFT | Matches RIGHT (Same Line) */}
              <div className="flex items-center justify-between">
                <h3 className="text-sm text-gray-800">Last 5 Games</h3>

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
                      <div className="w-7 h-7 text-[10px] font-bold rounded-full bg-green-400 text-white flex items-center justify-center shadow-md">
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
          {/* Tabs Container (top) */}
          {/* ✅ Inset Tabs Header (Floating Look) */}
          <div className="mx-0 mt-0 p-1.5 bg-blue-200 rounded-2xl shadow-inner flex items-center justify-between gap-2 flex-shrink-0">
            {[
              { key: "active", label: "LIVE", color: "green" },
              { key: "upcoming", label: "UPCOMING", color: "blue" },
              { key: "finished", label: "PREVIOUS", color: "yellow" },
            ].map((tab) => {
              const isActive = activeTab === tab.key;

              const activeColors = {
                green: "bg-green-500 text-white",
                blue: "bg-blue-500 text-white",
                yellow: "bg-yellow-400 text-black",
              }[tab.color];

              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`
          flex-1 text-center px-3 py-1.5 text-[11px] font-bold rounded-full transition-all
          ${isActive
                      ? `${activeColors} shadow-md`
                      : "bg-white text-gray-600 shadow-sm hover:bg-gray-100"
                    }
        `}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Search and Filter Section */}
          {/* Search + Team Filter + Clear */}
          <div className="mx-0 mt-2 mb-2 flex items-center gap-2 flex-shrink-0">
            {/* Search Input */}
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search by team"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-3 py-1 pr-7 text-xs rounded-lg border border-gray-300
                 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {/* <span className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">
      🔍
    </span> */}
            </div>

            {/* Team Filter */}
            <select
              value={selectedTeam}
              onChange={(e) => setSelectedTeam(e.target.value)}
              className="px-3 py-1 text-xs rounded-lg border border-gray-300
               focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="">All Teams</option>
              {getUniqueTeams().map((team) => (
                <option key={team} value={team}>
                  {team}
                </option>
              ))}
            </select>

            {/* Clear Filters */}
            <button
              onClick={() => {
                setSearchQuery("");
                setSelectedTeam("");
              }}
              disabled={!searchQuery && !selectedTeam}
              className={`px-3 py-1 text-xs rounded-lg font-semibold transition
      ${searchQuery || selectedTeam
                  ? "bg-red-500 text-white hover:bg-red-600"
                  : "bg-gray-200 text-gray-400 cursor-not-allowed"
                }
    `}
            >
              Clear
            </button>
          </div>


          {/* Tab Content Area (right) */}
          {/* <div className="flex-1 bg-amber-100 p-2 overflow-y-auto rounded-b-lg border-t border-gray-200"> */}
          <div className="mx-0 -mt-0 flex-1 bg-amber-100 p-2 overflow-y-auto rounded-2xl border border-blue-200 pb-20 min-h-0">
            {activeTab === "active" && (
              <div>
                {loadingBoards ? (
                  <div className="text-center py-6">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500 mx-auto"></div>
                    <p className="text-gray-400 italic text-xs mt-2">
                      Loading...
                    </p>
                  </div>
                ) : filteredBoards.length === 0 ? (
                  <div className="text-center py-6">
                    <div className="text-gray-400 text-3xl mb-1">🎲</div>
                    <p className="text-gray-400 italic text-xs">
                      {boards.length === 0
                        ? "No live games at the moment"
                        : (searchQuery || selectedTeam)
                          ? "No games match your search/filter criteria"
                          : "No live games at the moment"}
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {filteredBoards.map((game) => {
                      const p1 = game.players?.[0];
                      const p2 = game.players?.[1];
                      const p3 = game.players?.[2];
                      const p4 = game.players?.[3];

                      return (
                        <li
                          key={game.id}
                          className="relative w-full rounded-xl px-3 py-2 
  bg-gradient-to-r from-green-100 via-emerald-100 to-blue-100 
  border border-green-300 shadow-sm"
                        >

                          {/* ✅ DATE + BOARD */}
                          <div className="flex justify-between text-[10px] text-gray-700 mb-1 font-medium">
                            <span>
                              {formatISTDate(game.startTime)} →{" "}
                              {formatISTDate(game.endTime)}
                            </span>
                            <span className="bg-white px-2 py-0.5 rounded-full text-[9px] shadow">
                              Board {game.id}
                            </span>
                          </div>

                          {/* ✅ 4 TEAM MATCH LAYOUT */}
                          <div className="flex items-center justify-between gap-2">
                            {/* ✅ LEFT SIDE (TEAM 1 & 2) */}
                            <div className="flex flex-col gap-1 w-[40%]">
                              {[p1, p2].map((player, i) => (
                                <div
                                  key={i}
                                  className="relative flex items-center gap-2 bg-white/70 rounded-md px-2 py-1 shadow-sm"
                                >
                                  {/* ✅ RANK BADGE */}
                                  {player?.rank && (
                                    <div className="absolute -top-2 -left-2 flex items-center bg-yellow-100 px-1 py-0 rounded-full shadow z-10">
                                      <FaCrown
                                        className="text-yellow-600"
                                        size={10}
                                      />
                                      <span className="text-[9px] font-bold text-yellow-800 ml-0.5">
                                        #{player.rank}
                                      </span>
                                    </div>
                                  )}

                                  <img
                                    src={`/teamLogo/${player?.teamName}.png`}
                                    className="w-6 h-6 rounded-full bg-white p-0.5"
                                    onError={(e) =>
                                      (e.target.style.display = "none")
                                    }
                                  />

                                  <span className="text-[10px] font-semibold text-gray-800 truncate">
                                    {player?.teamName || player?.playerName}
                                  </span>

                                  <span className="ml-auto text-[11px] font-bold text-green-700">
                                    {player?.moves || 0}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* ✅ VS CENTER */}
                            <div
                              className="w-9 h-9 rounded-full bg-white text-blue-600 font-extrabold
      flex items-center justify-center text-[11px] shadow border border-blue-300"
                            >
                              VS
                            </div>

                            {/* ✅ RIGHT SIDE (TEAM 3 & 4) */}
                            <div className="flex flex-col gap-1 w-[40%]">
                              {[p3, p4].map((player, i) => (
                                <div
                                  key={i}
                                  className="relative flex items-center gap-2 bg-white/70 rounded-md px-2 py-1 shadow-sm"
                                >
                                  {/* ✅ RANK BADGE */}
                                  {player?.rank && (
                                    <div className="absolute -top-2 -right-2 flex items-center bg-yellow-100 px-1 py-0 rounded-full shadow z-10">
                                      <FaCrown
                                        className="text-yellow-600"
                                        size={10}
                                      />
                                      <span className="text-[9px] font-bold text-yellow-800 ml-0.5">
                                        #{player.rank}
                                      </span>
                                    </div>
                                  )}

                                  <span className="text-[11px] font-bold text-blue-700 mr-auto">
                                    {player?.moves || 0}
                                  </span>

                                  <span className="text-[10px] font-semibold text-gray-800 truncate text-right">
                                    {player?.teamName || player?.playerName}
                                  </span>

                                  <img
                                    src={`/teamLogo/${player?.teamName}.png`}
                                    className="w-6 h-6 rounded-full bg-white p-0.5"
                                    onError={(e) =>
                                      (e.target.style.display = "none")
                                    }
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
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
                ) : filteredBoards.length === 0 ? (
                  <div className="text-center py-6">
                    <div className="text-gray-400 text-3xl mb-1">📅</div>
                    <p className="text-gray-400 italic text-xs">
                      {boards.length === 0
                        ? "No upcoming games scheduled"
                        : (searchQuery || selectedTeam)
                          ? "No games match your search/filter criteria"
                          : "No upcoming games scheduled"}
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {filteredBoards.map((game) => {
                      const p1 = game.players?.[0];
                      const p2 = game.players?.[1];
                      const p3 = game.players?.[2];
                      const p4 = game.players?.[3];

                      return (
                        <li
                          key={game.id}
                          className="relative w-full rounded-xl px-3 py-2 
  bg-gradient-to-r from-green-100 via-emerald-100 to-blue-100 
  border border-green-300 shadow-sm"
                        >
                          {/* ✅ DATE + BOARD */}
                          <div className="flex justify-between text-[10px] text-gray-700 mb-1 font-medium">
                            <span>
                              {formatISTDate(game.startTime)} →{" "}
                              {formatISTDate(game.endTime)}
                            </span>
                            <span className="bg-white px-2 py-0.5 rounded-full text-[9px] shadow">
                              Board {game.id}
                            </span>
                          </div>

                          {/* ✅ 4 TEAM MATCH LAYOUT */}
                          <div className="flex items-center justify-between gap-2">
                            {/* ✅ LEFT SIDE (TEAM 1 & 2) */}
                            <div className="flex flex-col gap-1 w-[40%]">
                              {[p1, p2].map((player, i) => (
                                <div
                                  key={i}
                                  className="relative flex items-center gap-2 bg-white/70 rounded-md px-2 py-1 shadow-sm"
                                >
                                  {/* ✅ RANK BADGE */}
                                  {player?.rank && (
                                    <div className="absolute -top-2 -left-2 flex items-center bg-yellow-100 px-1 py-0 rounded-full shadow z-10">
                                      <FaCrown
                                        className="text-yellow-600"
                                        size={10}
                                      />
                                      <span className="text-[9px] font-bold text-yellow-800 ml-0.5">
                                        #{player.rank}
                                      </span>
                                    </div>
                                  )}

                                  <img
                                    src={`/teamLogo/${player?.teamName}.png`}
                                    className="w-6 h-6 rounded-full bg-white p-0.5"
                                    onError={(e) =>
                                      (e.target.style.display = "none")
                                    }
                                  />

                                  <span className="text-[10px] font-semibold text-gray-800 truncate">
                                    {player?.teamName || player?.playerName}
                                  </span>

                                  <span className="ml-auto text-[11px] font-bold text-green-700">
                                    {player?.moves || 0}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* ✅ VS CENTER */}
                            <div
                              className="w-9 h-9 rounded-full bg-white text-blue-600 font-extrabold
      flex items-center justify-center text-[11px] shadow border border-blue-300"
                            >
                              VS
                            </div>

                            {/* ✅ RIGHT SIDE (TEAM 3 & 4) */}
                            <div className="flex flex-col gap-1 w-[40%]">
                              {[p3, p4].map((player, i) => (
                                <div
                                  key={i}
                                  className="relative flex items-center gap-2 bg-white/70 rounded-md px-2 py-1 shadow-sm justify-end"
                                >
                                  {/* ✅ RANK BADGE */}
                                  {player?.rank && (
                                    <div className="absolute -top-2 -right-2 flex items-center bg-yellow-100 px-1 py-0 rounded-full shadow z-10">
                                      <FaCrown
                                        className="text-yellow-600"
                                        size={10}
                                      />
                                      <span className="text-[9px] font-bold text-yellow-800 ml-0.5">
                                        #{player.rank}
                                      </span>
                                    </div>
                                  )}

                                  <span className="text-[11px] font-bold text-blue-700">
                                    {player?.moves || 0}
                                  </span>

                                  <span className="text-[10px] font-semibold text-gray-800 truncate text-right">
                                    {player?.teamName || player?.playerName}
                                  </span>

                                  <img
                                    src={`/teamLogo/${player?.teamName}.png`}
                                    className="w-6 h-6 rounded-full bg-white p-0.5"
                                    onError={(e) =>
                                      (e.target.style.display = "none")
                                    }
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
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
                ) : filteredBoards.length === 0 ? (
                  <div className="text-center py-6">
                    <div className="text-gray-400 text-3xl mb-1">🏆</div>
                    <p className="text-gray-400 italic text-xs">
                      {boards.length === 0
                        ? "No previous games to show"
                        : (searchQuery || selectedTeam)
                          ? "No games match your search/filter criteria"
                          : "No previous games to show"}
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {filteredBoards.map((game) => {
                      const p1 = game.players?.[0];
                      const p2 = game.players?.[1];
                      const p3 = game.players?.[2];
                      const p4 = game.players?.[3];

                      return (
                        <li
                          key={game.id}
                          className="relative w-full rounded-xl px-3 py-2 
    bg-gradient-to-r from-green-100 via-emerald-100 to-blue-100 
    border border-green-300 shadow-sm"
                        >
                          {/* ✅ DATE + BOARD */}
                          <div className="flex justify-between text-[10px] text-gray-700 mb-1 font-medium">
                            <span>
                              {formatISTDate(game.startTime)} →{" "}
                              {formatISTDate(game.endTime)}
                            </span>
                            <span className="bg-white px-2 py-0.5 rounded-full text-[9px] shadow">
                              Board {game.id}
                            </span>
                          </div>

                          {/* ✅ 4 TEAM MATCH LAYOUT */}
                          <div className="flex items-center justify-between gap-2">
                            {/* ✅ LEFT SIDE (TEAM 1 & 2) */}
                            <div className="flex flex-col gap-1 w-[40%]">
                              {[p1, p2].map((player, i) => (
                                <div
                                  key={i}
                                  className="relative flex items-center gap-2 bg-white/70 rounded-md px-2 py-1 shadow-sm"
                                >
                                  {/* ✅ RANK BADGE */}
                                  {player?.rank && (
                                    <div className="absolute -top-2 -left-2 flex items-center bg-yellow-100 px-1 py-0 rounded-full shadow z-10">
                                      <FaCrown
                                        className="text-yellow-600"
                                        size={10}
                                      />
                                      <span className="text-[9px] font-bold text-yellow-800 ml-0.5">
                                        #{player.rank}
                                      </span>
                                    </div>
                                  )}

                                  <img
                                    src={`/teamLogo/${player?.teamName}.png`}
                                    className="w-6 h-6 rounded-full bg-white p-0.5"
                                    onError={(e) =>
                                      (e.target.style.display = "none")
                                    }
                                  />

                                  <span className="text-[10px] font-semibold text-gray-800 truncate">
                                    {player?.teamName || player?.playerName}
                                  </span>

                                  <span className="ml-auto text-[11px] font-bold text-green-700">
                                    {player?.moves || 0}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* ✅ VS CENTER */}
                            <div
                              className="w-9 h-9 rounded-full bg-white text-blue-600 font-extrabold
        flex items-center justify-center text-[11px] shadow border border-blue-300"
                            >
                              VS
                            </div>

                            {/* ✅ RIGHT SIDE (TEAM 3 & 4) */}
                            <div className="flex flex-col gap-1 w-[40%]">
                              {[p3, p4].map((player, i) => (
                                <div
                                  key={i}
                                  className="relative flex items-center gap-2 bg-white/70 rounded-md px-2 py-1 shadow-sm justify-end"
                                >
                                  {/* ✅ RANK BADGE */}
                                  {player?.rank && (
                                    <div className="absolute -top-2 -right-2 flex items-center bg-yellow-100 px-1 py-0 rounded-full shadow z-10">
                                      <FaCrown
                                        className="text-yellow-600"
                                        size={10}
                                      />
                                      <span className="text-[9px] font-bold text-yellow-800 ml-0.5">
                                        #{player.rank}
                                      </span>
                                    </div>
                                  )}

                                  <span className="text-[11px] font-bold text-blue-700">
                                    {player?.moves || 0}
                                  </span>

                                  <span className="text-[10px] font-semibold text-gray-800 truncate text-right">
                                    {player?.teamName || player?.playerName}
                                  </span>

                                  <img
                                    src={`/teamLogo/${player?.teamName}.png`}
                                    className="w-6 h-6 rounded-full bg-white p-0.5"
                                    onError={(e) =>
                                      (e.target.style.display = "none")
                                    }
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
