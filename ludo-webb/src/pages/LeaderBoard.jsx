import { useEffect, useState, useRef } from "react";
import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";

const playerMetricTabs = [
  { key: "points", label: "Points", icon: "/gameAssets/Coin-homepage.png" },
  // { key: "diceRolls", label: "Dice Rolls", icon: "/icons/Asset6.png" },
  { key: "moves", label: "Moves", icon: "/gameAssets/moves.png" },
  // {
  //   key: "movesEarned",
  //   label: "Moves Gained",
  //   icon: "/gameAssets/move-gain.png",
  // },
  // { key: "movesLost", label: "Moves Lost", icon: "/gameAssets/move-loss.png" },
  // { key: "kills", label: "Kills", icon: "/gameAssets/kill.png" },
  { key: "home", label: "Home", icon: "/icons/home.png" },

];

const teamMetricTabs = [
  // { key: "diceRolls", label: "Dice Rolls", icon: "/icons/Asset6.png" },
  { key: "points", label: "Points", icon: "/gameAssets/Coin-homepage.png" },
  { key: "moves", label: "Moves", icon: "/gameAssets/moves.png" },
  // {
  //   key: "movesEarned",
  //   label: "Moves Gained",
  //   icon: "/gameAssets/move-gain.png",
  // },
  // { key: "movesLost", label: "Moves Lost", icon: "/gameAssets/move-loss.png" },
  // { key: "kills", label: "Kills", icon: "/gameAssets/kill.png" },
  { key: "home", label: "Home", icon: "/icons/home.png" },
];

const metricConfigs = {
  moves: { path: "moves", label: "Moves" },
  points: { path: "mr-points", label: "Points" },
  kills: { path: "kills", label: "Kills" },
  movesEarned: { path: "moves-earned", label: "Moves Gained" },
  movesLost: { path: "moves-lost", label: "Moves Lost" },
  // diceRolls: { path: "dice-roll-balance", label: "Dice Rolls" },
  home: { path: "home", label: "Home" },
};

const SCROLLBAR_STYLES = `
.scroll-slim {
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.2) transparent;
}
.scroll-slim::-webkit-scrollbar {
  height: 3px;
}
.scroll-slim::-webkit-scrollbar-track {
  background: transparent;
}
.scroll-slim::-webkit-scrollbar-thumb {
  background-color: rgba(148, 163, 184, 0.25);
  border-radius: 9999px;
}
.scroll-slim::-webkit-scrollbar-thumb:hover {
  background-color: rgba(148, 163, 184, 0.45);
}
`;

const Leaderboard = () => {
  const [user] = useState(() => {
    try {
      const stored =
        typeof globalThis.window !== "undefined"
          ? globalThis.localStorage.getItem("user")
          : null;
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [token] = useState(() => {
    try {
      return typeof globalThis.window !== "undefined"
        ? globalThis.localStorage.getItem("token")
        : null;
    } catch { 
      return null;
    }
  });

  const [view, setView] = useState("team");
  const [activeMetric, setActiveMetric] = useState("moves");
  const [division, setDivision] = useState("team");
  const [limit] = useState("all");
  const [entries, setEntries] = useState([]);
  const [highlight, setHighlight] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState([]);
  const [selectedYearIdx, setSelectedYearIdx] = useState(0);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(null);
  const [selectedWeek, setSelectedWeek] = useState(null);
  const [filtersLoading, setFiltersLoading] = useState(false);
  const [flmMrIds, setFlmMrIds] = useState([]);
  const [brandOptions, setBrandOptions] = useState([]);
  const [selectedBrand, setSelectedBrand] = useState("");
  const [brandsLoading, setBrandsLoading] = useState(false);
  const [teamOptions, setTeamOptions] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState("");
  const [zoneOptions, setZoneOptions] = useState([]);
  const [selectedZone, setSelectedZone] = useState("");

  // Dropdown state for team filter in table header
  const [showTeamDropdown, setShowTeamDropdown] = useState(false);

  // State for metrics tabs scroll indicators
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(true);
  const metricsTabsRef = useRef(null);

  const role = user?.role?.toLowerCase?.() ?? "";
  const isFlm = role === "flm";
  const isSlm = role === "slm";
  const isTlm = role === "tlm";
  const isManager = isFlm || isSlm || isTlm;
  const managerLevel =
    role === "flm"
      ? "flm"
      : role === "slm"
      ? "slm"
      : role === "tlm"
      ? "tlm"
      : "flm";

  const currentMetricTabs =
    division === "player" ? playerMetricTabs : teamMetricTabs;
  const activeMetricConfig =
    metricConfigs[activeMetric] ?? metricConfigs.points;
  const activeMetricTab =
    currentMetricTabs.find((tab) => tab.key === activeMetric) ??
    currentMetricTabs[0];
  const isMetricSupported = activeMetricTab && !!activeMetricConfig?.path;

  const scrollMetricsLeft = () => {
    if (!metricsTabsRef.current) return;
    metricsTabsRef.current.scrollBy({
      left: -120,
      behavior: "smooth",
    });
  };
  
  const scrollMetricsRight = () => {
    if (!metricsTabsRef.current) return;
    metricsTabsRef.current.scrollBy({
      left: 120,
      behavior: "smooth",
    });
  };
  

  // Helper function to get metric value from entry (handles both team and player rank)
  const getMetricValue = (entry) => {
    if (!entry) return 0;
    
    // For player rank, check if rank is an object and extract metric from it
    if (division === "player" && typeof entry.rank === 'object' && entry.rank !== null) {
      switch (activeMetric) {
        case "moves":
          return entry.rank.moves ?? 0;
        case "movesEarned":
          return entry.rank.movesGained ?? 0;
        case "movesLost":
          return entry.rank.movesLost ?? 0;
        case "kills":
          return entry.rank.kills ?? 0;
        case "home":
          return entry.rank.homes ?? 0;
        case "points":
          return entry.totalPoints ?? entry.metricValue ?? 0;
        case "diceRolls":
          return entry.diceRollBalance ?? entry.metricValue ?? 0;
        default:
          return entry.metricValue ?? 0;
      }
    }
    
    // For team rank or when rank is not an object, use existing logic
    return entry?.metricValue ??
      entry?.totalPoints ??
      entry?.diceRollBalance ??
      entry?.totalDiceRollBalance ??
      entry?.totalHomePawns ??
      0;
  };
  const shouldShowFilters =
    division === "player"
      ? activeMetric === "points" ||
        activeMetric === "diceRolls" ||
        activeMetric === "moves" ||
        activeMetric === "kills" ||
        activeMetric === "movesEarned" ||
        activeMetric === "movesLost" ||
        activeMetric === "home"
      : activeMetric === "moves" ||
        activeMetric === "points" ||
        activeMetric === "diceRolls" ||
        activeMetric === "kills" ||
        activeMetric === "movesEarned" ||
        activeMetric === "movesLost" ||
        activeMetric === "home";

  const selectedYear =
    Array.isArray(filters) &&
    typeof selectedYearIdx === "number" &&
    selectedYearIdx >= 0 &&
    selectedYearIdx < filters.length
      ? filters[selectedYearIdx] ?? null
      : null;
  const months = Array.isArray(selectedYear?.months) ? selectedYear.months : [];
  const selectedMonth =
    selectedMonthIdx != null &&
    typeof selectedMonthIdx === "number" &&
    selectedMonthIdx >= 0 &&
    selectedMonthIdx < months.length
      ? months[selectedMonthIdx] ?? null
      : null;
  const weeks = Array.isArray(selectedMonth?.weeks) ? selectedMonth.weeks : [];

  useEffect(() => {
    const fetchFilters = async () => {
      try {
        setFiltersLoading(true);
        const { data } = await axios.get(
          `${BASE_URL}/api/flm/leaderboard/filters`
        );
        if (
          data?.success &&
          Array.isArray(data.years) &&
          data.years.length > 0
        ) {
          setFilters(data.years);

          // Auto-select year based on current month
          const currentDate = new Date();
          const currentMonth = currentDate.getMonth(); // 0-11 (0=Jan, 9=Oct, 10=Nov, 11=Dec)

          // Oct, Nov, Dec (months 9, 10, 11) = use current year
          // Jan-Sep (months 0-8) = use next year
          let targetYear;
          if (currentMonth >= 9) {
            // Oct, Nov, Dec - use current calendar year (2025)
            targetYear = currentDate.getFullYear();
          } else {
            // Jan-Sep - use current calendar year (which would be 2026 in Jan 2026)
            targetYear = currentDate.getFullYear();
          }

          // Find the index of the target year
          const yearIndex = data.years.findIndex((y) => y.year === targetYear);
          setSelectedYearIdx(yearIndex >= 0 ? yearIndex : 0);
        } else {
          setFilters([]);
          setSelectedYearIdx(0);
        }
      } catch (filterError) {
        console.error("Failed to load leaderboard filters:", filterError);
        setFilters([]);
      } finally {
        setFiltersLoading(false);
      }
    };

    fetchFilters();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fetchTeamsAndZones = async () => {
      if (!token || !isMetricSupported) {
        setTeamOptions([]);
        setZoneOptions([]);
        return;
      }
      try {
        const params = new URLSearchParams();
        params.append("division", division);
        params.append("limit", "all");
        if (division === "team") {
          params.append("managerLevel", managerLevel);
        }

        // For player division with game metrics, use mr-points endpoint and pass sortBy
        let endpointPath = activeMetricConfig?.path ?? "points";
        if (
          division === "player" &&
          (activeMetric === "moves" ||
            activeMetric === "movesEarned" ||
            activeMetric === "movesLost" ||
            activeMetric === "kills" ||
            activeMetric === "home")
        ) {
          endpointPath = "mr-points";
          const sortByMap = {
            moves: "moves",
            movesEarned: "movesGained",
            movesLost: "movesLost",
            kills: "kills",
            home: "homes",
          };
          params.append("sortBy", sortByMap[activeMetric] || "points");
        }

        const { data } = await axios.get(
          `${BASE_URL}/api/flm/leaderboard/${endpointPath}?${params.toString()}`,
          {
            headers: {
              Authorization: token ? `Bearer ${token}` : undefined,
            },
          }
        );

        if (!cancelled && data?.success) {
          const entriesData = Array.isArray(data.data) ? data.data : [];

          const uniqueTeams = [
            ...new Set(
              entriesData
                .map((entry) => entry?.teamName)
                .filter(Boolean)
                .filter(
                  (name) =>
                    name !== null &&
                    name !== undefined &&
                    String(name).trim() !== ""
                )
            ),
          ].sort();

          const uniqueZones = [
            ...new Set(
              entriesData
                .map((entry) => entry?.zone)
                .filter(Boolean)
                .filter(
                  (zone) =>
                    zone !== null &&
                    zone !== undefined &&
                    String(zone).trim() !== ""
                )
            ),
          ].sort();

          setTeamOptions(uniqueTeams.map((team) => ({ id: team, name: team })));
          setZoneOptions(uniqueZones.map((zone) => ({ id: zone, name: zone })));
        }
      } catch (error) {
        console.error("Failed to fetch teams and zones:", error);
        if (!cancelled) {
          setTeamOptions([]);
          setZoneOptions([]);
        }
      }
    };

    fetchTeamsAndZones();

    return () => {
      cancelled = true;
    };
  }, [
    token,
    division,
    managerLevel,
    activeMetricConfig?.path,
    isMetricSupported,
  ]);

  useEffect(() => {
    let cancelled = false;
    const fetchBrands = async () => {
      if (!token || activeMetric !== "points") {
        setBrandOptions([]);
        setSelectedBrand("");
        return;
      }
      try {
        setBrandsLoading(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/brands`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const normalizeBrands = (rawList) => {
            if (!Array.isArray(rawList)) return [];
            return rawList
              .map((item) => {
                if (!item) return null;
                if (typeof item === "string") {
                  return { id: item, name: item };
                }
                if (typeof item === "object") {
                  const id =
                    item.id ?? item.brandCode ?? item.brandId ?? item.brandName;
                  const name =
                    item.brandName ?? item.name ?? item.displayName ?? id;
                  if (!id || !name) return null;
                  return { id: String(id), name: String(name) };
                }
                return null;
              })
              .filter(Boolean);
          };

          const extractArray = (payload) => {
            if (Array.isArray(payload)) return payload;
            if (!payload || typeof payload !== "object") return [];
            if (Array.isArray(payload.brands)) return payload.brands;
            if (Array.isArray(payload.data)) return payload.data;
            if (payload.data) return extractArray(payload.data);
            return [];
          };

          const normalized = normalizeBrands(extractArray(data));
          setBrandOptions(normalized);
        }
      } catch (error) {
        console.error("Failed to fetch brands:", error);
        if (!cancelled) {
          setBrandOptions([]);
        }
      } finally {
        if (!cancelled) {
          setBrandsLoading(false);
        }
      }
    };

    fetchBrands();

    return () => {
      cancelled = true;
    };
  }, [token, activeMetric]);

useEffect(() => {
  let cancelled = false;
  const fetchLeaderboard = async () => {
    if (!token || !isMetricSupported) {
      setEntries([]);
      setHighlight(null);
      return;
    }
    try {
      setLoading(true);
      setError("");
      const params = new URLSearchParams();
      
      // ✅ Don't append division for team points - it's in the endpoint path
      if (!(division === "team" && activeMetric === "points")) {
        params.append("division", division);
      }
      
      params.append("limit", String(limit));
      
      // ✅ Only append managerLevel for non-points team metrics
      if (division === "team" && activeMetric !== "points") {
        params.append("managerLevel", managerLevel);
      }
      
      if (user?.id) {
        params.append("userId", String(user.id));
      }
      if (role) {
        params.append("userRole", role);
      }
      if (
        shouldShowFilters &&
        selectedWeek?.startDate &&
        selectedWeek?.endDate
      ) {
        params.append("startDate", selectedWeek.startDate);
        params.append("endDate", selectedWeek.endDate);
      }
      if (activeMetric === "points" && selectedBrand) {
        const selectedBrandObj = brandOptions.find(
          (b) => b.id === selectedBrand
        );
        if (selectedBrandObj) {
          params.append("brandId", selectedBrandObj.id);
          params.append("brandName", selectedBrandObj.name);
        }
      }
      if (selectedTeam) {
        params.append("teamName", selectedTeam);
      }
      // Zone filter works for both player and team leaderboards
      if (selectedZone) {
        params.append("zone", selectedZone);
      }

      // Determine endpoint path
      let endpointPath = activeMetricConfig?.path ?? "points";
      
      // ✅ TEAM POINTS - Use new team/points endpoint
      if (division === "team" && activeMetric === "points") {
        endpointPath = "team/points";
        // Team points supports sorting by various metrics
        const teamSortByMap = {
          points: "points",
          moves: "moves",
          movesEarned: "movesGained",
          movesLost: "movesLost",
          kills: "kills",
          home: "homes",
          avgPoints: "avgPointsPerMr",
        };
        // Default sort by points, but allow override if you add sort controls
        params.append("sortBy", teamSortByMap[activeMetric] || "points");
      }
      // ✅ PLAYER RANK with game metrics - Use mr-points endpoint
      else if (
        division === "player" &&
        (activeMetric === "moves" ||
          activeMetric === "movesEarned" ||
          activeMetric === "movesLost" ||
          activeMetric === "kills" ||
          activeMetric === "home")
      ) {
        endpointPath = "mr-points";
        const sortByMap = {
          moves: "moves",
          movesEarned: "movesGained",
          movesLost: "movesLost",
          kills: "kills",
          home: "homes",
        };
        params.append("sortBy", sortByMap[activeMetric] || "points");
      }

      const { data } = await axios.get(
        `${BASE_URL}/api/flm/leaderboard/${endpointPath}?${params.toString()}`,
        {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        }
      );

      if (!cancelled) {
        if (data?.success) {
          const entriesData = Array.isArray(data.data) ? data.data : [];
          setEntries(entriesData);

          // ✅ Handle highlight for TEAM leaderboard
          if (division === "team") {
            setFlmMrIds([]);
            setHighlight(data.highlight ?? null);
          }
          // Handle highlight for PLAYER leaderboard (managers)
          else if (
            isManager &&
            division === "player" &&
            user?.id &&
            entriesData.length > 0
          ) {
            const managerMrEntries = entriesData.filter(
              (entry) => entry?.isHighlighted === true
            );

            if (managerMrEntries.length > 0) {
              const highestRankEntry = managerMrEntries.reduce(
                (highest, current) => {
                  const currentRank = typeof current?.rank === 'object' ? current?.rank?.rank : current?.rank;
                  const highestRank = typeof highest?.rank === 'object' ? highest?.rank?.rank : highest?.rank;
                  return (currentRank ?? Infinity) <
                    (highestRank ?? Infinity)
                    ? current
                    : highest;
                }
              );

              const mrIds = managerMrEntries
                .map((entry) => entry?.mrId)
                .filter(Boolean);
              setFlmMrIds(mrIds);

              setHighlight({
                ...highestRankEntry,
                isManagerHighest: true,
                totalMrs: managerMrEntries.length,
                managerType: role,
              });
            } else {
              setFlmMrIds([]);
              setHighlight(data.highlight ?? null);
            }
          } else {
            setFlmMrIds([]);
            setHighlight(data.highlight ?? null);
          }
        } else {
          setEntries([]);
          setHighlight(null);
          setFlmMrIds([]);
          setError(data?.message ?? "Unable to load leaderboard.");
        }
      }
    } catch (fetchError) {
      if (!cancelled) {
        console.error("Failed to fetch leaderboard:", fetchError);
        setEntries([]);
        setHighlight(null);
        setError(
          fetchError?.response?.data?.message ??
            "Unable to load leaderboard. Try again later."
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  };

  fetchLeaderboard();

  return () => {
    cancelled = true;
  };
}, [
  activeMetric,
  activeMetricConfig?.path,
  division,
  isMetricSupported,
  limit,
  role,
  isManager,
  selectedWeek,
  selectedBrand,
  brandOptions,
  selectedTeam,
  selectedZone,
  shouldShowFilters,
  token,
  user,
]);





  // Check scroll position for metrics tabs to show/hide arrows
  useEffect(() => {
    const checkScrollPosition = () => {
      if (metricsTabsRef.current) {
        const { scrollLeft, scrollWidth, clientWidth } = metricsTabsRef.current;
        setShowLeftArrow(scrollLeft > 0);
        setShowRightArrow(scrollLeft < scrollWidth - clientWidth - 1);
      }
    };

    // Check on mount and when division/metrics change
    checkScrollPosition();

    const scrollContainer = metricsTabsRef.current;
    if (scrollContainer) {
      scrollContainer.addEventListener("scroll", checkScrollPosition);
      // Also check on resize
      window.addEventListener("resize", checkScrollPosition);
      
      return () => {
        scrollContainer.removeEventListener("scroll", checkScrollPosition);
        window.removeEventListener("resize", checkScrollPosition);
      };
    }
  }, [division, activeMetric, currentMetricTabs]);

  const formatMetricLabel = activeMetricConfig?.label ?? "Metric Value";

  const handleMonthSelect = (index) => {
    if (typeof index !== "number" || index < 0) return;
    if (selectedMonthIdx === index) {
      setSelectedMonthIdx(null);
      setSelectedWeek(null);
      return;
    }
    setSelectedMonthIdx(index);
    setSelectedWeek(null);
  };

  const handleWeekSelect = (week) => {
    if (week && typeof week === "object") {
      setSelectedWeek(week);
    }
  };

  const handleClearFilter = () => {
    setSelectedMonthIdx(null);
    setSelectedWeek(null);
  };

  const handleBrandChange = (e) => {
    setSelectedBrand(e.target.value);
  };

  const handleClearBrand = () => {
    setSelectedBrand("");
  };

  const handleTeamChange = (e) => {
    setSelectedTeam(e.target.value);
  };

  const handleTeamSelectFromDropdown = (teamId) => {
    setSelectedTeam(teamId);
    setShowTeamDropdown(false);
  };

  const handleZoneChange = (e) => {
    setSelectedZone(e.target.value);
  };

  const handleClearTeamZone = () => {
    setSelectedTeam("");
    setSelectedZone("");
  };

  const truncateName = (name) => {
    if (!name) return "—";
    const words = name.trim().split(/\s+/);
    if (words.length >= 3) {
      // If 3 or more words, keep only first 2
      return words.slice(0, 2).join(" ");
    }
    return name;
  };

  // Add this helper function to render team entries
const renderTeamEntry = (entry, index) => {
  return (
    <div 
      key={entry.teamName} 
      className={`leaderboard-entry ${entry.isHighlighted ? 'highlighted' : ''}`}
    >
      <div className="rank">#{entry.rank?.rank || index + 1}</div>
      <div className="team-info">
        <div className="team-name">{entry.teamName}</div>
        {entry.zone && <div className="zone">{entry.zone}</div>}
        <div className="mr-count">{entry.mrCount} MRs</div>
      </div>
      <div className="stats">
        <div className="total-points">{entry.totalPoints?.toLocaleString()}</div>
        <div className="avg-points">Avg: {entry.avgPointsPerMr?.toFixed(2)}</div>
      </div>
      {/* Show game stats if viewing moves/kills/etc */}
      {activeMetric !== "points" && (
        <div className="game-stats">
          {activeMetric === "moves" && <span>Moves: {entry.rank?.moves}</span>}
          {activeMetric === "kills" && <span>Kills: {entry.rank?.kills}</span>}
          {activeMetric === "home" && <span>Homes: {entry.rank?.homes}</span>}
        </div>
      )}
    </div>
  );
};

// In your render, use conditional rendering:
// {entries.map((entry, index) => 
//   division === "team" 
//     ? renderTeamEntry(entry, index)
//     : renderPlayerEntry(entry, index) // Your existing player render
// )}


  return (
    <>
      <style>{SCROLLBAR_STYLES}</style>
      <div
        className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-1 pb-20 text-slate-900 font-sans"
        style={{ backgroundImage: "url('/newAssets/bgMain.png')" }}
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-2">
          <div className="space-y-1 bg-[#000078] rounded-2xl px-2 py-1 shadow-sm backdrop-blur">
           
            <div className="px-1 py-1 flex rounded-full  border-slate-200 bg-gradient-to-l from-[#5368de] to-[#000078] text-[10px] font-semibold uppercase shadow-[-8px_0_15px_rgba(0,0,0,0.65)]">
              {[
                {
                  key: "team",
                  label: "Team Rank",
                  // icon: "/icons/team-lead.png",
                },
                {
                  key: "player",
                  label: "Player Rank",
                  // icon: "/icons/icons8-person-40.png",
                },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    const newDivision = tab.key === "team" ? "team" : "player";
                    setView(tab.key);
                    setDivision(newDivision);
                    handleClearTeamZone();
                    if (newDivision === "player") {
                      setActiveMetric("points");
                    } else {
                      const newMetricTabs = teamMetricTabs;
                      const isCurrentMetricAvailable = newMetricTabs.some(
                        (t) => t.key === activeMetric
                      );
                      if (!isCurrentMetricAvailable) {
                        setActiveMetric(newMetricTabs[0]?.key ?? "diceRolls");
                      }
                    }
                  }}
                  className={`flex-1 rounded-full px-3 py-1 transition flex items-center justify-center gap-1 ${
                    view === tab.key
                      ? "bg-gradient-to-r from-[#6362c5] via-[#998cff] to-[#6649ff] text-white shadow-inner shadow-indigo-200"
                      : "text-white"
                  }`}
                >
                  {tab.icon && (
                    <img
                      src={tab.icon}
                      alt={tab.label}
                      className="w-5 h-5 object-contain min-w-[20px] min-h-[20px]"
                      onError={(e) => {
                        e.target.style.display = "none";
                      }}
                    />
                  )}
                  {tab.label}
                </button>
              ))}
            </div>
 {shouldShowFilters && (
              <div className="rounded-2xl border-slate-100 bg-gradient-to-l from-[#5368de] to-[#000078] p-1.5 shadow-[-8px_0_15px_rgba(0,0,0,0.65)]">
                <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-wide text-white">
                  {(selectedWeek ||
                    (activeMetric === "points" && selectedBrand) ||
                    selectedTeam ||
                    selectedZone) && (
                    <button
                      type="button"
                      onClick={() => {
                        handleClearFilter();
                        handleClearBrand();
                        handleClearTeamZone();
                      }}
                      className="ml-auto rounded-full border border-rose-200 px-2 py-0 text-white hover:bg-rose-50 mb-1"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  {/* REMOVED YEAR FILTER - Auto-selected based on month */}

                  {/* Months - always show if available */}
                  {months.length > 0 && (
                    <div className="scroll-slim flex items-center gap-1 overflow-x-auto pb-0.5 text-[10px] font-semibold text-white ">
                      {months.map((month, idx) => (
                        <button
                          key={`${selectedYear?.year ?? "unknown"}-${
                            month?.month ?? idx
                          }`}
                          type="button"
                          onClick={() => handleMonthSelect(idx)}
                          className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 ${
                            selectedMonthIdx === idx
                              ? "border-slate-600 bg-gradient-to-l to-[#000078] text-white shadow-inner shadow-indigo-50"
                              : "border-slate-800 text-white"
                          }`}
                        >
                          {month?.monthName
                            ? month.monthName.slice(0, 3).toUpperCase()
                            : "—"}
                        </button>
                      ))}
                    </div>
                  )}

                  {selectedMonthIdx != null && weeks.length > 0 && (
                    <div className="scroll-slim flex gap-1.5 overflow-x-auto pb-0.5 text-[9px] bg-gradient-to-l to-[#000078] text-white shadow-inner font-semibold uppercase tracking-wide">
                      {weeks.map((week, idx) => (
                        <button
                          key={`${week?.startDate ?? "start"}-${
                            week?.endDate ?? "end"
                          }-${idx}`}
                          type="button"
                          onClick={() => week && handleWeekSelect(week)}
                          className={`flex-shrink-0 rounded-2xl px-3 py-1 text-left ${
                            selectedWeek === week
                              ? "border-slate-200 bg-gradient-to-l to-[#000078] text-white shadow-inner shadow-indigo-100"
                              : " text-white bg-[#000078]"
                          }`}
                        >
                          <div className="text-[10px]">
                            {week?.label ?? "—"}
                          </div>
                          <div className="text-[8px] lowercase text-slate-400">
                            {week?.startDate ?? "—"} → {week?.endDate ?? "—"}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-1 bg-gradient-to-l from-[#5368de] to-[#000078] rounded-2xl px-2 py-1 shadow-[-8px_0_15px_rgba(0,0,0,0.65)]">
              <div className="flex items-center gap-1">
                {/* Left Arrow Indicator */}
                {showLeftArrow && (
                  <button
  type="button"
  onClick={scrollMetricsLeft}
  className="flex-shrink-0 w-6 h-6 flex items-center justify-center
             rounded-full bg-white/20 hover:bg-white/30
             active:scale-95 transition"
>
  <svg
    className="w-3 h-3 text-white"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={3}
      d="M15 19l-7-7 7-7"
    />
  </svg>
</button>

                )}

                <div
                  ref={metricsTabsRef}
                  className="flex justify-evenly gap-17"
                >
                  {currentMetricTabs.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveMetric(tab.key)}
                      className={`flex-shrink-0 rounded-full  px-5.5 py-1.5 transition flex items-center justify-evenly ${
                        activeMetric === tab.key
                          ? "border-indigo-300 bg-gradient-to-r from-[#6362c5] via-[#998cff] to-[#6649ff] text-slate-700 shadow-sm"
                          : "border-slate-200 text-slate-500 hover:border-slate-300 "
                      }`}
                    >
                      {tab.icon && (
                        <img
                          src={tab.icon}
                          alt={tab.label}
                          className="w-5 h-5 object-contain "
                          onError={(e) => {
                            e.target.style.display = "none";
                          }}
                        />
                      )}
                      {/* <span className="text-[10px] font-semibold whitespace-nowrap">
                        {tab.label}
                      </span> */}
                    </button>
                  ))}
                </div>

                {/* Right Arrow Indicator */}
                {showRightArrow && (
                  <button
                  type="button"
                  onClick={scrollMetricsRight}
                  className="flex-shrink-0 w-6 h-6 flex items-center justify-center
                             rounded-full bg-white/20 hover:bg-white/30
                             active:scale-95 transition"
                >
                  <svg
                    className="w-3 h-3 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </button>
                
                )}
              </div>
            </div>
            {activeMetric === "points" && (
              // <div className="rounded-lg border border-slate-200 bg-gradient-to-l from-[#5368de] to-[#000078] px-2 py-1">
              <select
                value={selectedBrand}
                onChange={handleBrandChange}
                className="w-full rounded-xl mt-3 border border-slate-200 bg-[#000078] px-2 py-1.5 text-[10px] text-white shadow-sm focus:border-primary focus:outline-none"
                disabled={brandsLoading}
              >
                <option value="">
                  {brandsLoading ? "Loading brands..." : "All Brands"}
                </option>
                {brandOptions.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            )}

            {/* Zone Filter - COMMENTED OUT */}
            {/* {shouldShowFilters && (
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-200 bg-white/70 px-2 py-1">
                  <select
                    value={selectedTeam}
                    onChange={handleTeamChange}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] text-slate-700 shadow-sm focus:border-primary focus:outline-none"
                  >
                    <option value="">All Teams</option>
                    {teamOptions.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white/70 px-2 py-1">
                  <select
                    value={selectedZone}
                    onChange={handleZoneChange}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] text-slate-700 shadow-sm focus:border-primary focus:outline-none"
                  >
                    <option value="">All Zones</option>
                    {zoneOptions.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )} */}
          </div>

          <section className="space-y-2 rounded-2xl border-slate-200 bg-[#000076] px-1 py-1 shadow-sm">
            {isMetricSupported && highlight && (
              <div className="rounded-3xl border border-amber-200 bg-gradient-to-r from-[#6362c5] via-[#998cff] to-[#6649ff] px-3 py-2 text-sm text-white shadow-sm">
                <p className="text-[8px] font-semibold uppercase tracking-wide text-white">
                  {isManager &&
                  division === "player" &&
                  highlight?.isManagerHighest
                    ? `Highest Rank Among Your (${
                        highlight?.totalMrs ?? 0
                      }) MRs`
                    : "Your Rank"}
                </p>
                <div className=" flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-xs text-white">
                    {typeof highlight?.rank === 'object' ? highlight?.rank?.rank : highlight?.rank ?? "—"} •{" "}
                    {division === "team"
                      ? highlight?.managerName ?? "—"
                      : highlight?.mrName ?? highlight?.flmName ?? "—"}
                  </span>
                  <span className="font-semibold text-xs flex items-center gap-1">
                    {activeMetricTab?.icon && (
                      <img
                        src={activeMetricTab.icon}
                        alt={formatMetricLabel}
                        className="w-4 h-4 object-contain"
                        onError={(e) => {
                          e.target.style.display = "none";
                        }}
                      />
                    )}
                    {getMetricValue(highlight)}
                  </span>
                </div>
              </div>
            )}

{showTeamDropdown && (
  <div
    className="
      absolute z-[9999] mt-12 w-48 ml-10
      rounded-lg bg-[#000078] border border-slate-200 shadow-xl
      max-h-48 overflow-y-auto
    "
  >
    {teamOptions.map((team) => (
      <button
        key={team.id}
        onClick={() => {
          handleTeamSelectFromDropdown(team.id);
          setShowTeamDropdown(false);
        }}
        className="
          block w-full px-3 py-2
          text-left text-[12px] font-medium text-white
          hover:bg-slate-100
        "
      >
        {team.name}
      </button>
    ))}
  </div>
)}

            <div className="mt-2 overflow-x-auto scroll-slim rounded-2xl ">

              <table className="w-full table-auto border-separate border-spacing-y-2 text-[11px] sm:text-xs">
                {/* ===================== HEADER ===================== */}
                <thead className="bg-gradient-to-r from-[#5368de] to-[#000078] text-white shadow-inner shadow-indigo-100 rounded-2xl">
                  <tr>
                    <th colSpan={3} className="px-3 py-2">
                       <div className="grid grid-cols-[30%_35%_20%] gap-5 items-center font-semibold">
                        {/* Team */}
                        <div className="flex items-left gap-1 justify-center relative">
                          <span>Team</span>

                          {shouldShowFilters && (
                            <button
                              type="button"
                              onClick={() =>
                                setShowTeamDropdown(!showTeamDropdown)
                              }
                              className="p-0.5 hover:bg-white/20 rounded transition"
                            >
                              <svg
                                className="w-3 h-3"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M19 9l-7 7-7-7"
                                />
                              </svg>
                            </button>
                          )}
                        </div>

                        {/* Captain */}
                        <div className="text-left">
                          {division === "team" ? "Captain" : "Player"}
                        </div>

                        {/* Dice Rolls */}
                        <div className="text-left whitespace-nowrap">
                          {formatMetricLabel}
                        </div>
                      </div>
                    </th>
                  </tr>
                </thead>

                {/* ===================== BODY ===================== */}
                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-4 text-center text-slate-400"
                      >
                        Loading leaderboard...
                      </td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-4 text-center text-rose-500"
                      >
                        {error}
                      </td>
                    </tr>
                  ) : entries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-4 text-center text-slate-400"
                      >
                        No leaderboard data available.
                      </td>
                    </tr>
                  ) : (
                    entries.map((entry, entryIdx) => {
                      const teamName = entry?.teamName ?? entry?.team ?? "";
                      const sanitizedTeamName = teamName
                        ? String(teamName)
                            .trim()
                            .replace(/[^a-zA-Z0-9\s]/g, "")
                            .replace(/\s+/g, "")
                        : "";

                      return (
                        <tr key={entryIdx} className="text-[12px] sm:text-sm">
                          <td colSpan={3} className="p-0">
                            <div
                              className="grid grid-cols-[45%_35%_20%] items-center
                           bg-gradient-to-r from-[#5368de] to-[#000078]
                           text-white px-3 py-2 rounded-xl
                           shadow-md shadow-indigo-900/30"
                            >
                              {/* Team + Rank */}
                              <div className="flex items-center gap-2">
                                <span className="font-medium min-w-[20px]">
                                  {typeof entry?.rank === 'object' ? entry?.rank?.rank : entry?.rank ?? "—"}.
                                </span>

                                {teamName ? (
                                  <TeamLogoCell
                                    teamName={sanitizedTeamName}
                                    displayName={teamName}
                                  />
                                ) : (
                                  "—"
                                )}
                              </div>

                              {/* Captain */}
                              <div className="text-left ml-[-35px]">
                                {division === "team"
                                  ? truncateName(entry?.managerName)
                                  : truncateName(
                                      entry?.mrName ?? entry?.flmName
                                    )}
                              </div>

                              {/* Dice Rolls */}
                              <div className="text-left font-semibold">
                                {getMetricValue(entry)}
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </>
  );
};

const TeamLogoCell = ({ teamName, displayName }) => {
  const [showImage, setShowImage] = useState(true);
  const [imageFormat, setImageFormat] = useState("png");

  if (!teamName) {
    return <span className="text-[12px] sm:text-sm">—</span>;
  }

  const getImageSrc = () => {
    if (imageFormat === "png") return `/teamLogo/${teamName}.png`;
    if (imageFormat === "svg") return `/teamLogo/${teamName}.svg`;
    if (imageFormat === "jpg") return `/teamLogo/${teamName}.jpg`;
    return null;
  };

  const handleImageError = () => {
    if (imageFormat === "png") {
      setImageFormat("svg");
    } else if (imageFormat === "svg") {
      setImageFormat("jpg");
    } else {
      setShowImage(false);
    }
  };

  if (!showImage) {
    return <span className="text-[12px] sm:text-sm">{displayName}</span>;
  }

  return (
    <div className="flex items-center justify-center">
      <img
        src={getImageSrc()}
        alt={displayName}
        className="w-8 h-8 object-contain"
        onError={handleImageError}
      />
    </div>
  ); 
};

export default Leaderboard;
