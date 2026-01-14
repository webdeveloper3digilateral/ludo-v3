import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FaTimes, FaCamera, FaTrash, FaChartBar, FaUser, FaTrophy, FaFire } from "react-icons/fa";
import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import { FiLogOut } from "react-icons/fi";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const ProfilePage = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("profile");
  const [selectedImage, setSelectedImage] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [profileImageUrl, setProfileImageUrl] = useState(null);
  const [matchStats, setMatchStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const fileInputRef = useRef(null);

  const API_BASE = "https://ludorx.digilateral.com";

  useEffect(() => {
    // Get user from localStorage
    try {
      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);
      } else {
        // Redirect to login if no user
        navigate("/login");
      }
    } catch (err) {
      console.error("Error reading user from localStorage:", err);
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    if (user) {
      fetchProfileData();
    }
  }, [user]);

  const fetchProfileData = async () => {
    if (!user) return;
    
    try {
      setLoading(true);
      console.log("🔍 Fetching profile data for user:", user);
      const playerId = user.role === "FLM" ? user.id : user.id;

      console.log("👤 Fetching for:", { playerId, role: user.role });

      // Get profile image
      const imageRes = await fetch(
        `${API_BASE}/profile/get?playerId=${playerId}&role=${user.role}`
      );
      const imageData = await imageRes.json();
      if (imageData.success && imageData.imageUrl) {
        setProfileImageUrl(imageData.imageUrl);
      }

      // Get match stats
      const statsRes = await fetch(`${API_BASE}/api/mr/details`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(user.role === "MR" ? { mrId: user.id } : { flmId: user.id }),
          role: user.role,
        }),
      });

      const statsData = await statsRes.json();
      console.log("📊 Stats response:", statsData);
      
      if (statsData.success) {
        setMatchStats(statsData.data.matchStats);
      } else {
        console.error("Stats API error:", statsData.message);
      }
    } catch (err) {
      console.error("Error fetching profile data:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedImage(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedImage || !user) return;

    setUploading(true);
    const formData = new FormData();
    formData.append("profileImage", selectedImage);
    formData.append("playerId", user.id || user.flmId);
    formData.append("role", user.role);

    try {
      const response = await fetch(`${API_BASE}/profile/upload`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        alert("Profile picture updated!");
        setProfileImageUrl(data.imageUrl);
        setSelectedImage(null);
        // Refresh profile data
        fetchProfileData();
      } else {
        alert(data.message || "Upload failed");
      }
    } catch (err) {
      console.error("Upload failed:", err);
      alert("Failed to upload");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete profile picture?") || !user) return;

    try {
      const response = await fetch(`${API_BASE}/profile/delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId: user.id || user.flmId,
          role: user.role,
        }),
      });

      const data = await response.json();

      if (data.success) {
        alert("Profile picture deleted!");
        setProfileImageUrl(null);
        // Refresh profile data
        fetchProfileData();
      } else {
        alert(data.message || "Delete failed");
      }
    } catch (err) {
      console.error("Delete failed:", err);
      alert("Failed to delete");
    }
  };

  const getTopPerformers = (teamStats) => {
    if (!teamStats || teamStats.length === 0) return { topMoves: null, topRolls: null };

    const sorted = [...teamStats].sort((a, b) => b.totalMoves - a.totalMoves);
    const topMoves = sorted[0];

    const sortedByRolls = [...teamStats].sort((a, b) => b.totalDiceRolls - a.totalDiceRolls);
    const topRolls = sortedByRolls[0];

    return { topMoves, topRolls };
  };

  const getLeastActive = (teamStats) => {
    if (!teamStats || teamStats.length === 0) return { leastMoves: null, leastRolls: null };

    const sorted = [...teamStats].sort((a, b) => a.totalMoves - b.totalMoves);
    const leastMoves = sorted[0];

    const sortedByRolls = [...teamStats].sort((a, b) => a.totalDiceRolls - b.totalDiceRolls);
    const leastRolls = sortedByRolls[0];

    return { leastMoves, leastRolls };
  };

  if (!user) {
    return null; // Will redirect in useEffect
  }

  return (
    // <div className="min-h-screen bg-gradient-to-b from-white to-gray-50 pb-20" 
    <div className="min-h-screen bg-[#F8FAFC] pb-20"


    style={{ backgroundImage: "url('/newAssets/bgMain.png')" }}>
      {/* Logout Confirmation Modal */}
      {showLogoutModal && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-gradient-to-br from-[#1c3a82] via-[#58629e] to-[#371b8b] text-white rounded-2xl shadow-2xl p-6 mx-4 max-w-sm w-full z-[10002]">
            <div className="flex flex-col items-center text-center gap-4">
              <p className="font-semibold text-base">
                Are you sure you want to logout?
              </p>

              <div className="flex gap-3 w-full">
                <button
                  onClick={() => {
                    localStorage.clear();
                    window.location.href = "/";
                  }}
                  className="flex-1 bg-red-500 hover:bg-red-600 text-white text-sm px-4 py-2.5 rounded-full font-medium transition-all"
                >
                  Logout
                </button>

                <button
                  onClick={() => setShowLogoutModal(false)}
                  className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 text-sm px-4 py-2.5 rounded-full font-medium transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col bg-gradient-to-b from-[#1c3a82] to-[#000078] ">
        {/* Header and Tabs - Combined sticky section */}
        {/* <div className="sticky top-0 z-10 bg-white"> */}
        <div className="sticky top-0 z-10">
  <div className="mx-auto max-w-5xl px-3 pt-3">
    <div className="rounded-2xl bg-[#000078] p-2 shadow-md backdrop-blur">
      
      {/* Header Row */}
      <div className="flex items-center justify-between px-2 pb-2">
        <button
          onClick={() => setShowLogoutModal(true)}
          className="flex items-center gap-1.5 rounded-full bg-[#5368de] px-3 py-1 text-[11px] font-semibold text-white shadow hover:bg-red-600 transition"
        >
          <FiLogOut className="h-3.5 w-3.5" />
          Logout
        </button>

        <button
          onClick={() => navigate(-1)}
          className="rounded-full p-2 text-white hover:bg-white/10 transition"
        >
          <FaTimes size={16} />
        </button>
      </div>

      {/* Segmented Tabs */}
      <div className="flex rounded-full border border-white/10 bg-gradient-to-l from-[#5368de] to-[#000078] p-1 text-[12px] font-semibold uppercase shadow-[-8px_0_15px_rgba(0,0,0,0.6)]">
        
        <button
          onClick={() => setActiveTab("profile")}
          className={`flex-1 rounded-full px-3 py-1.5 transition flex items-center justify-center gap-1
            ${
              activeTab === "profile"
                ? "bg-gradient-to-r from-[#6362c5] via-[#998cff] to-[#6649ff] text-white shadow-inner shadow-indigo-200"
                : "text-white/80 hover:text-white"
            }`}
        >
          <FaUser size={14} />
          Profile
        </button>

        <button
          onClick={() => setActiveTab("stats")}
          className={`flex-1 rounded-full px-3 py-1.5 transition flex items-center justify-center gap-1
            ${
              activeTab === "stats"
                ? "bg-gradient-to-r from-[#6362c5] via-[#998cff] to-[#6649ff] text-white shadow-inner shadow-indigo-200"
                : "text-white/80 hover:text-white"
            }`}
        >
          <FaChartBar size={14} />
          {user.role === "FLM" ? "Team Stats" : "My Stats"}
        </button>

      </div>
    </div>
  </div>
</div>


        {/* Content - Scrollable */}
        <div className="flex-1 overflow-y-auto px-4 py-5 pb-4">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="animate-spin rounded-full h-16 w-16 border-4 border-purple-200 border-t-[#371b8b]"></div>
            </div>
          ) : activeTab === "profile" ? (
            // ===== PROFILE TAB =====
            <div className="space-y-6">
              <div className="flex flex-col items-center bg-gradient-to-br from-[#1c3a82]/80 via-[#58629e]/70 to-[#371b8b]/80
text-white border-white/20 backdrop-blur rounded-2xl p-6 shadow-md border border-purple-100">
                <div className="relative">
                  <div className="absolute inset-0 bg-gradient-to-br from-[#6600cc] via-[#9966ff] to-[#371b8b] rounded-full blur-md opacity-40"></div>
                  <img
                    src={profileImageUrl || "/profile.jpg"}
                    alt="profile"
                    className="relative w-28 h-28 rounded-full border-4 border-[#9966ff] shadow-xl object-cover ring-4 ring-purple-100"
                  />
                  <div className="absolute -bottom-1 -right-1 bg-gradient-to-br from-[#6600cc] to-[#371b8b] rounded-full p-2 shadow-lg">
                    <FaUser className="text-white" size={12} />
                  </div>
                </div>
                <p className="text-lg font-bold text-white mt-4">
                  {user.mrName || user.flmName}
                </p>
                <p className="text-xs text-gray-500 bg-purple-100 px-3 py-1 rounded-full mt-1">
                  ID: {user.id || user.flmId}
                </p>
              </div>

              <div className="space-y-3">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleImageSelect}
                  accept="image/*"
                  className="hidden"
                />

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full bg-gradient-to-r from-[#6600cc] via-[#9966ff] to-[#6633ff] hover:from-[#5500aa] hover:via-[#8855ee] hover:to-[#5522dd] active:scale-95 text-white py-4 rounded-xl font-bold transition-all shadow-lg flex items-center justify-center gap-3"
                >
                  <FaCamera size={18} />
                  {selectedImage ? "Change Image" : "Upload New Picture"}
                </button>

                {selectedImage && (
                  <div className="bg-gradient-to-br from-purple-50 to-purple-100 border-2 border-purple-300 rounded-xl p-4 shadow-sm">
                    <p className="text-sm text-purple-900 mb-3 font-medium">
                      📷 Selected: {selectedImage.name}
                    </p>
                    <button
                      onClick={handleUpload}
                      disabled={uploading}
                      className="w-full bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 disabled:from-gray-400 disabled:to-gray-500 active:scale-95 text-white py-3.5 rounded-xl font-bold transition-all shadow-md"
                    >
                      {uploading ? "Uploading..." : "✓ Confirm Upload"}
                    </button>
                  </div>
                )}

                {profileImageUrl && (
                  <button
                    onClick={handleDelete}
                    className="w-full bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 active:scale-95 text-white py-4 rounded-xl font-bold transition-all shadow-lg flex items-center justify-center gap-3"
                  >
                    <FaTrash size={16} />
                    Delete Profile Picture
                  </button>
                )}
              </div>
            </div>
          ) : (
            // ===== STATS TAB =====
            <div className="space-y-5">
              <div className="bg-gradient-to-br from-[#1c3a82] via-[#58629e] to-[#371b8b] text-white rounded-2xl p-5 shadow-lg">
                <p className="text-sm font-medium opacity-90 mb-1">Total Matches</p>
                <p className="text-4xl font-black">
                  {matchStats?.totalMatchesPlayed || 0}
                </p>
              </div>

              {!matchStats || matchStats.teamStats.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center shadow-md">
                  <p className="text-gray-400 font-medium">No match data available</p>
                </div>
              ) : (
                matchStats.teamStats.map((match, index) => {
                  const { topMoves, topRolls } = getTopPerformers(match.teamStats);
                  const { leastMoves, leastRolls } = getLeastActive(match.teamStats);

                  return (
                    <div key={match.boardId}>
                      <div className="bg-gradient-to-r from-[#1c3a82] via-[#58629e] to-[#371b8b] text-white rounded-xl px-4 py-3 mb-4 shadow-md">
                        <h4 className="font-bold text-center text-lg">
                          Match #{index + 1}
                        </h4>
                        <p className="text-xs text-center text-purple-100 mt-1">
                          Board: {match.boardId}
                        </p>
                      </div>

                      {/* ===== FLM VIEW: Top & Least Performers ===== */}
                      {user.role === "FLM" && (
                        <div className="space-y-3 mb-5">
                          <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-xl p-4 border border-emerald-300 shadow-sm">
                            <div className="flex items-center gap-2 mb-3">
                              <FaTrophy className="text-amber-500" size={18} />
                              <h5 className="font-bold text-emerald-900">Top Performers</h5>
                            </div>
                            <div className="space-y-2">
                              <div className="flex justify-between items-center bg-white p-3 rounded-lg shadow-sm">
                                <span className="text-xs font-semibold text-gray-600">
                                  Most Moves
                                </span>
                                <span className="text-sm font-black text-emerald-700">
                                  {topMoves?.playerName.split(" ")[0]} • {topMoves?.totalMoves}
                                </span>
                              </div>
                              <div className="flex justify-between items-center bg-white p-3 rounded-lg shadow-sm">
                                <span className="text-xs font-semibold text-gray-600">
                                  Most Rolls
                                </span>
                                <span className="text-sm font-black text-[#371b8b]">
                                  {topRolls?.playerName.split(" ")[0]} • {topRolls?.totalDiceRolls}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="bg-gradient-to-br from-orange-50 to-red-50 rounded-xl p-4 border border-orange-300 shadow-sm">
                            <div className="flex items-center gap-2 mb-3">
                              <FaFire className="text-orange-500" size={18} />
                              <h5 className="font-bold text-orange-900">Needs Boost</h5>
                            </div>
                            <div className="space-y-2">
                              <div className="flex justify-between items-center bg-white p-3 rounded-lg shadow-sm">
                                <span className="text-xs font-semibold text-gray-600">
                                  Least Moves
                                </span>
                                <span className="text-sm font-black text-orange-700">
                                  {leastMoves?.playerName.split(" ")[0]} • {leastMoves?.totalMoves}
                                </span>
                              </div>
                              <div className="flex justify-between items-center bg-white p-3 rounded-lg shadow-sm">
                                <span className="text-xs font-semibold text-gray-600">
                                  Least Rolls
                                </span>
                                <span className="text-sm font-black text-red-700">
                                  {leastRolls?.playerName.split(" ")[0]} • {leastRolls?.totalDiceRolls}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* ===== MR VIEW: Personal Contribution ===== */}
                      {user.role === "MR" && (
                        <div className="grid grid-cols-2 gap-3 mb-5">
                          <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-4 rounded-xl border border-purple-300 shadow-md">
                            <p className="text-xs text-gray-600 font-semibold mb-1">Your Moves</p>
                            <p className="text-3xl font-black text-[#6600cc]">
                              {match.mrContribution?.movesPercentage || 0}%
                            </p>
                            <p className="text-xs text-gray-500 mt-2 font-medium">
                              {match.mrContribution?.totalMoves || 0} moves
                            </p>
                          </div>
                          <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 p-4 rounded-xl border border-emerald-300 shadow-md">
                            <p className="text-xs text-gray-600 font-semibold mb-1">Your Rolls</p>
                            <p className="text-3xl font-black text-emerald-600">
                              {match.mrContribution?.rollsPercentage || 0}%
                            </p>
                            <p className="text-xs text-gray-500 mt-2 font-medium">
                              {match.mrContribution?.totalRolls || 0} rolls
                            </p>
                          </div>
                        </div>
                      )}

                      {/* ===== BAR CHARTS ===== */}
                      <div className="space-y-4">
                        {/* Moves Bar Chart */}
                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 shadow-sm">
                          <p className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                            <span className="w-1 h-5 bg-[#371b8b] rounded"></span>
                            Moves Distribution
                          </p>
                          {/* <div className="h-56 bg-white rounded-lg p-3 shadow-inner"> */}
                          <div className="h-56 bg-[#0f1b3d]/60 rounded-lg p-3 shadow-inner border border-white/10">

                            <Bar
                              data={{
                                labels: match.teamStats.map((p) => p.playerName.split(" ")[0]),
                                datasets: [
                                  {
                                    label: "Total Moves",
                                    data: match.teamStats.map((p) => p.totalMoves),
                                    backgroundColor: match.teamStats.map((p) =>
                                      user.role === "MR" && p.playerId === user.id
                                        ? "#6600cc"
                                        : p.role === "FLM"
                                        ? "#10B981"
                                        : "#CBD5E1"
                                    ),
                                    borderColor: "transparent",
                                    borderWidth: 0,
                                    borderRadius: 6,
                                    barThickness: 40,
                                  },
                                ],
                              }}
                              options={{
                                responsive: true,
                                maintainAspectRatio: false,
                                plugins: {
                                  legend: { display: false },
                                  tooltip: {
                                    backgroundColor: "#1F2937",
                                    padding: 12,
                                    titleFont: { size: 13, weight: "bold" },
                                    bodyFont: { size: 12 },
                                    cornerRadius: 8,
                                    displayColors: false,
                                    callbacks: {
                                      label: (context) => {
                                        const player = match.teamStats[context.dataIndex];
                                        return `${player.playerName}: ${context.parsed.y} moves`;
                                      },
                                    },
                                  },
                                },
                                scales: {
                                  y: {
                                    beginAtZero: true,
                                    grid: { 
                                      color: "#F3F4F6",
                                      drawBorder: false,
                                    },
                                    border: { display: false },
                                    ticks: { 
                                      font: { size: 11, weight: "600" },
                                      color: "#6B7280",
                                      padding: 8,
                                    },
                                  },
                                  x: {
                                    grid: { display: false },
                                    border: { display: false },
                                    ticks: { 
                                      font: { size: 11, weight: "600" },
                                      color: "#374151",
                                      padding: 8,
                                    },
                                  },
                                },
                              }}
                            />
                          </div>
                        </div>

                        {/* Dice Rolls Bar Chart */}
                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 shadow-sm">
                          <p className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                            <span className="w-1 h-5 bg-emerald-600 rounded"></span>
                            Dice Rolls Distribution
                          </p>
                          {/* <div className="h-56 bg-white rounded-lg p-3 shadow-inner"> */}
                          <div className="h-56 bg-[#0f1b3d]/60 rounded-lg p-3 shadow-inner border border-white/10">

                            <Bar
                              data={{
                                labels: match.teamStats.map((p) => p.playerName.split(" ")[0]),
                                datasets: [
                                  {
                                    label: "Total Dice Rolls",
                                    data: match.teamStats.map((p) => p.totalDiceRolls),
                                    backgroundColor: match.teamStats.map((p) =>
                                      user.role === "MR" && p.playerId === user.id
                                        ? "#10B981"
                                        : p.role === "FLM"
                                        ? "#9966ff"
                                        : "#E2E8F0"
                                    ),
                                    borderColor: "transparent",
                                    borderWidth: 0,
                                    borderRadius: 6,
                                    barThickness: 40,
                                  },
                                ],
                              }}
                              options={{
                                responsive: true,
                                maintainAspectRatio: false,
                                plugins: {
                                  legend: { display: false },
                                  tooltip: {
                                    backgroundColor: "#1F2937",
                                    padding: 12,
                                    titleFont: { size: 13, weight: "bold" },
                                    bodyFont: { size: 12 },
                                    cornerRadius: 8,
                                    displayColors: false,
                                    callbacks: {
                                      label: (context) => {
                                        const player = match.teamStats[context.dataIndex];
                                        return `${player.playerName}: ${context.parsed.y} rolls`;
                                      },
                                    },
                                  },
                                },
                                scales: {
                                  y: {
                                    beginAtZero: true,
                                    grid: { 
                                      color: "#F3F4F6",
                                      drawBorder: false,
                                    },
                                    border: { display: false },
                                    ticks: { 
                                      font: { size: 11, weight: "600" },
                                      color: "#6B7280",
                                      padding: 8,
                                    },
                                  },
                                  x: {
                                    grid: { display: false },
                                    border: { display: false },
                                    ticks: { 
                                      font: { size: 11, weight: "600" },
                                      color: "#374151",
                                      padding: 8,
                                    },
                                  },
                                },
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;


