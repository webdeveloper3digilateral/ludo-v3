import React, { useEffect, useState, useRef } from "react";
import axios from "axios";
import { toast, Toaster } from "react-hot-toast";
import { RotatingLines } from "react-loader-spinner";
import Sidebar from "../components/Sidebar/Sidebar";
import Header from "../components/Header/Header";
import BackGroundImg from "../assets/bg.png";
import CoinIcon from "../assets/gameAssets/Coin-homepage.png";
import MovesIcon from "../assets/gameAssets/moves.png";
import HomeIcon from "../assets/gameAssets/ghar.png";

const BASE_URL = import.meta.env.VITE_API_URL || "https://ludorx3.digilateral.com";

const playerMetricTabs = [
  { key: "points", label: "Points", icon: CoinIcon },
  { key: "moves", label: "Moves", icon: MovesIcon },
  { key: "home", label: "Home", icon: HomeIcon },
];

const teamMetricTabs = [
  { key: "points", label: "Points", icon: CoinIcon },
  { key: "moves", label: "Moves", icon: MovesIcon },
  { key: "home", label: "Home", icon: HomeIcon },
];

const metricConfigs = {
  moves: { path: "moves", label: "Moves" },
  points: { path: "mr-points", label: "Points" },
  kills: { path: "kills", label: "Kills" },
  movesEarned: { path: "moves-earned", label: "Moves Gained" },
  movesLost: { path: "moves-lost", label: "Moves Lost" },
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
.scrollbar-hide {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
.scrollbar-hide::-webkit-scrollbar {
  display: none;
}
`;

export const Leaderboard = () => {
  const pageName = "Leaderboard";

  // Get user and token from localStorage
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

  // Tab State
  const [activeTab, setActiveTab] = useState("MR"); // 'MR' or 'TEAM'
  const [activeMetric, setActiveMetric] = useState("points");

  // Common States
  const [loading, setLoading] = useState(false);
  const [leaderboardData, setLeaderboardData] = useState([]);
  const [businessUnit, setBusinessUnit] = useState("");

  // Month/Week states
  // const [selectedMonth, setSelectedMonth] = useState('11');
  // const [selectedYear] = useState('2025');
  const [selectedWeek, setSelectedWeek] = useState(null);
  const [showWeekBar, setShowWeekBar] = useState(false);
  // const [selectedMonthForWeeks, setSelectedMonthForWeeks] = useState(null);
  const [isWeeklyView, setIsWeeklyView] = useState(false);
  // const [weekRangesWithDates, setWeekRangesWithDates] = useState([]);

  // ✅ NEW (same as Component-2)
  const [filters, setFilters] = useState([]);
  const [selectedYearIdx, setSelectedYearIdx] = useState(0);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(null);
  const [filtersLoading, setFiltersLoading] = useState(false);

  // Week filter state for API
  const [selectedWeekFilter, setSelectedWeekFilter] = useState(null);

  // State for metrics tabs scroll indicators
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(true);
  const metricsTabsRef = useRef(null);

  // Get role and manager level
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
    activeTab === "MR" ? playerMetricTabs : teamMetricTabs;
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

  // Helper function to get metric value from entry
  const getMetricValue = (entry) => {
    if (!entry) return 0;

    const division = activeTab === "MR" ? "player" : "team";

    // For player rank, check if rank is an object and extract metric from it
    if (
      division === "player" &&
      typeof entry.rank === "object" &&
      entry.rank !== null
    ) {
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
    if (
      division === "team" &&
      typeof entry.rank === "object" &&
      entry.rank !== null
    ) {
      switch (activeMetric) {
        case "moves":
          return entry.rank.moves ?? 0;
        case "kills":
          return entry.rank.kills ?? 0;
        case "home":
          return entry.rank.homes ?? 0;
        case "points":
          return entry.totalPoints ?? entry.metricValue ?? 0;
        default:
          return entry.totalPoints ?? entry.metricValue ?? 0;
      }
    }

    return (
      entry?.metricValue ??
      entry?.totalPoints ??
      entry?.diceRollBalance ??
      entry?.totalDiceRollBalance ??
      entry?.totalHomePawns ??
      0
    );
  };

  const formatMetricLabel = activeMetricConfig?.label ?? "Points";

  // // ✅ MONTH CONFIGURATION
  // const months = [
  //   { name: 'NOV', value: '11' },
  //   { name: 'DEC', value: '12' },
  //   { name: 'JAN', value: '01' },
  //   { name: 'FEB', value: '02' },
  // ];

  // // ✅ WEEK RANGES FOR EACH MONTH (ISO week numbers)
  // const weekRangesForMonths = {
  //   '11': [44, 45, 46, 47, 48],
  //   '12': [49, 50, 51, 52, 1],
  //   '01': [1, 2, 3, 4, 5],
  //   '02': [6, 7, 8, 9],
  // };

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

  const shouldShowFilters =
    activeTab === "MR"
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

  // ✅ GET BUSINESS UNIT FROM LOCALSTORAGE
  useEffect(() => {
    const storedBusinessUnit = localStorage.getItem("BusinessUnit");
    if (storedBusinessUnit) {
      setBusinessUnit(storedBusinessUnit);
    }
  }, []);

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

  // ✅ FETCH OVERALL DATA
  const fetchOverallData = async () => {
    if (!token || !isMetricSupported) return;

    try {
      setLoading(true);

      const params = new URLSearchParams();
      const division = activeTab === "MR" ? "player" : "team";

      // Don't append division for team points - it's in the endpoint path
      if (!(division === "team" && activeMetric === "points")) {
        params.append("division", division);
      }

      params.append("limit", "all");

      // Only append managerLevel for non-points team metrics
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

      // Determine endpoint path
      let endpointPath = activeMetricConfig?.path ?? "points";

      // TEAM POINTS - Use new team/points endpoint
      if (division === "team" && activeMetric === "points") {
        endpointPath = "team/points";
        const teamSortByMap = {
          points: "points",
          moves: "moves",
          movesEarned: "movesGained",
          movesLost: "movesLost",
          kills: "kills",
          home: "homes",
          avgPoints: "avgPointsPerMr",
        };
        params.append("sortBy", teamSortByMap[activeMetric] || "points");
      }
      // PLAYER RANK with game metrics - Use mr-points endpoint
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

      const response = await axios.get(
        `${BASE_URL}/api/flm/leaderboard/${endpointPath}?${params.toString()}`,
        {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        }
      );

      if (response.data?.success) {
        const entriesData = Array.isArray(response.data.data)
          ? response.data.data
          : [];
        setLeaderboardData(entriesData);
      } else {
        setLeaderboardData([]);
        toast.error(response.data?.message || "Failed to fetch leaderboard");
      }
      setLoading(false);
    } catch (error) {
      console.error("Error fetching overall data:", error);
      toast.error("Failed to fetch leaderboard");
      setLeaderboardData([]);
      setLoading(false);
    }
  };

  // ✅ FETCH WEEKLY DATA
  const fetchWeeklyData = async (week) => {
    if (!week?.startDate || !week?.endDate) return;

    try {
      setLoading(true);

      const params = new URLSearchParams();
      const division = activeTab === "MR" ? "player" : "team";

      if (!(division === "team" && activeMetric === "points")) {
        params.append("division", division);
      }

      params.append("limit", "all");

      if (division === "team" && activeMetric !== "points") {
        params.append("managerLevel", managerLevel);
      }

      params.append("startDate", week.startDate);
      params.append("endDate", week.endDate);

      let endpointPath = activeMetricConfig?.path ?? "points";

      if (division === "team" && activeMetric === "points") {
        endpointPath = "team/points";
        params.append("sortBy", "points");
      }

      const { data } = await axios.get(
        `${BASE_URL}/api/flm/leaderboard/${endpointPath}?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (data?.success) {
        setLeaderboardData(data.data || []);
        setIsWeeklyView(true);
      } else {
        setLeaderboardData([]);
      }
    } catch (err) {
      console.error("Weekly fetch error", err);
      toast.error("Failed to load weekly data");
    } finally {
      setLoading(false);
    }
  };

  const handleMonthSelect = (index) => {
    if (typeof index !== "number" || index < 0) return;
    if (selectedMonthIdx === index) {
      setSelectedMonthIdx(null);
      setSelectedWeek(null);
      setIsWeeklyView(false);
      fetchOverallData();
      return;
    }
    setSelectedMonthIdx(index);
    setSelectedWeek(null);
    setIsWeeklyView(false);
  };

  const handleWeekSelect = (week) => {
    if (week && typeof week === "object") {
      if (!week?.startDate || !week?.endDate) return;
      setSelectedWeek(week);
      fetchWeeklyData(week);
    }
  };

  const handleClearFilter = () => {
    setSelectedMonthIdx(null);
    setSelectedWeek(null);
    setIsWeeklyView(false);
    fetchOverallData();
  };

  // ✅ FETCH MONTHLY TOTAL
  const handleMonthlyTotal = async () => {
    if (!token || !isMetricSupported) return;

    try {
      setLoading(true);

      const params = new URLSearchParams();
      const division = activeTab === "MR" ? "player" : "team";

      // Don't append division for team points - it's in the endpoint path
      if (!(division === "team" && activeMetric === "points")) {
        params.append("division", division);
      }

      params.append("limit", "all");

      // Only append managerLevel for non-points team metrics
      if (division === "team" && activeMetric !== "points") {
        params.append("managerLevel", managerLevel);
      }

      if (user?.id) {
        params.append("userId", String(user.id));
      }
      if (role) {
        params.append("userRole", role);
      }

      // Calculate month start and end dates for the selected month
      if (!selectedMonth || !selectedYear) {
        toast.error("Please select a month first");
        setLoading(false);
        return;
      }

      const year = selectedYear.year;
      const month = selectedMonth.month;
      const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
      const lastDay = new Date(year, month, 0).getDate();
      const endDate = `${year}-${String(month).padStart(2, "0")}-${String(
        lastDay
      ).padStart(2, "0")}`;

      params.append("startDate", startDate);
      params.append("endDate", endDate);

      // Determine endpoint path
      let endpointPath = activeMetricConfig?.path ?? "points";

      // TEAM POINTS - Use new team/points endpoint
      if (division === "team" && activeMetric === "points") {
        endpointPath = "team/points";
        const teamSortByMap = {
          points: "points",
          moves: "moves",
          movesEarned: "movesGained",
          movesLost: "movesLost",
          kills: "kills",
          home: "homes",
          avgPoints: "avgPointsPerMr",
        };
        params.append("sortBy", teamSortByMap[activeMetric] || "points");
      }
      // PLAYER RANK with game metrics - Use mr-points endpoint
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

      const response = await axios.get(
        `${BASE_URL}/api/flm/leaderboard/${endpointPath}?${params.toString()}`,
        {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        }
      );

      if (response.data?.success) {
        const entriesData = Array.isArray(response.data.data)
          ? response.data.data
          : [];
        setLeaderboardData(entriesData);
        setIsWeeklyView(true);
        setSelectedWeek("TOTAL");
        setSelectedWeekFilter(null);
      } else {
        setLeaderboardData([]);
        toast.error(response.data?.message || "Failed to fetch monthly total");
      }
      setLoading(false);
    } catch (error) {
      console.error("❌ Error fetching monthly total:", error);
      toast.error("Failed to fetch monthly total");
      setLeaderboardData([]);
      setLoading(false);
    }
  };

  // ✅ HANDLE MONTH CLICK
  const handleMonthClick = (monthValue) => {
    if (selectedMonthForWeeks === monthValue && showWeekBar) {
      setShowWeekBar(false);
      setSelectedMonthForWeeks(null);
      setIsWeeklyView(false);
      setSelectedWeek(null);
      setWeekRangesWithDates([]);
      fetchOverallData();
    } else {
      setSelectedMonth(monthValue);
      setSelectedMonthForWeeks(monthValue);
      setShowWeekBar(true);
      setSelectedWeek(null);
      setIsWeeklyView(false);
      fetchOverallData();
    }
  };

  // ✅ HANDLE TAB CHANGE
  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setShowWeekBar(false);
    setSelectedMonthForWeeks(null);
    setIsWeeklyView(false);
    setSelectedWeek(null);
    setSelectedMonthIdx(null);
    setWeekRangesWithDates([]);
    setLeaderboardData([]);
    // Reset to points when switching tabs
    setActiveMetric("points");
  };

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
  }, [activeTab, activeMetric, currentMetricTabs]);

  // ✅ INITIAL LOAD & TAB CHANGE
  useEffect(() => {
    if (token && isMetricSupported && !selectedWeek) {
      fetchOverallData();
    }
  }, [token, activeTab, activeMetric, isMetricSupported]);

  return (
    <>
      <style>{SCROLLBAR_STYLES}</style>
      <div className="grid grid-cols-2 absolute max-h-[120vh]">
        <Sidebar />
        <div
          className="sm:w-[85vw] w-[92vw] z-1 bg-white absolute sm:left-[230px] left-[10px] h-[100vh] sm:overflow-hidden"
          style={{ borderRadius: "80px" }}
        >
          <div className="h-[100px] mb-[-20px]">
            <Header pageName={pageName} />
          </div>

          <div className="w-full h-auto">
            <div
              style={{
                backgroundImage: `url(${BackGroundImg})`,
                backgroundBlendMode: "overlay",
              }}
              className="border-indigo-500 border-2 bg-cover bg-no-repeat mx-auto max-w-screen sm:w-[80vw] relative sm:left-[10px] sm:bottom-5"
            >
              <div className="overflow-y-auto max-h-screen sm:w-full w-full rounded-2xl shadow-md">
                <div className="overflow-x-auto">
                  {loading ? (
                    <div className="flex justify-center items-center h-[60vh]">
                      <RotatingLines
                        visible={true}
                        height="56"
                        width="56"
                        strokeColor="purple"
                        strokeWidth="5"
                        animationDuration="0.75"
                        ariaLabel="rotating-lines-loading"
                      />
                    </div>
                  ) : (
                    <div className="overflow-hidden">
                      {/* ✅ TAB SELECTOR (MR RANK / TEAM RANK) */}
                      {/* <div className="flex justify-around items-center border-b-2 border-gray-300">
                      <button
                        onClick={() => handleTabChange('MR')}
                        className={`text-sm font-bold px-6 py-2 transition-all ${
                          activeTab === 'MR'
                            ? 'text-pink-500'
                            : 'text-black'
                        }`}
                      >
                        MR RANK
                      </button>
                      <button
                        onClick={() => handleTabChange('TEAM')}
                        className={`text-sm font-bold px-6 py-2 transition-all ${
                          activeTab === 'TEAM'
                            ? 'text-pink-500'
                            : 'text-black'
                        }`}
                      >
                        TEAM RANK
                      </button>
                    </div> */}
                      {/* <div className="mx-auto my-2 flex max-w-2xl justify-center"> */}
                      <div className="flex justify-around items-center border-b-2 border-gray-300 bg-gradient-to-r from-slate-100 to-gray-200 rounded-t-lg p-1">
                        {[
                          { key: "MR", label: "MR Rank" },
                          { key: "TEAM", label: "Team Rank" },
                        ].map((tab) => (
                          <button
                            key={tab.key}
                            onClick={() => handleTabChange(tab.key)}
                            className={`text-sm font-bold px-6 py-2 transition-all duration-300 uppercase relative group
        ${
          activeTab === tab.key
            ? "text-indigo-700 bg-white shadow-lg shadow-indigo-200 rounded-lg transform scale-105 z-10"
            : "text-gray-700 hover:text-indigo-500 hover:scale-105 hover:bg-white/50 backdrop-blur-sm rounded-lg"
        }`}
                          >
                            {tab.label}
                            {/* Optional underline effect for active tab */}
                            {activeTab === tab.key && (
                              <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 w-4 h-1 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full shadow-md"></div>
                            )}
                          </button>
                        ))}
                      </div>

                      {/* </div> */}

                      {/* ✅ DATE FILTERS */}
                      {/* {shouldShowFilters && (
                      <div className="rounded-2xl border-slate-100 bg-gradient-to-l from-[#5368de] to-[#000078] p-1.5 shadow-[-8px_0_15px_rgba(0,0,0,0.65)]">
                        <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-wide text-white">
                          {selectedWeek && (
                            <button
                              type="button"
                              onClick={handleClearFilter}
                              className="ml-auto rounded-full border border-rose-200 px-2 py-0 text-white hover:bg-rose-50 mb-1"
                            >
                              Clear
                            </button>
                          )}
                        </div>

                        <div className="space-y-1">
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
                                    selectedWeek && typeof selectedWeek === 'object' && selectedWeek.startDate === week?.startDate && selectedWeek.endDate === week?.endDate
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
                              
                              <button
                                onClick={() => {
                                  handleMonthlyTotal();
                                  setSelectedWeek("TOTAL");
                                }}
                                className={`flex-shrink-0 rounded-2xl px-3 py-1 text-left ${
                                  selectedWeek === "TOTAL"
                                    ? "border-slate-200 bg-gradient-to-l to-[#000078] text-white shadow-inner shadow-indigo-100"
                                    : " text-white bg-[#000078]"
                                }`}
                              >
                                <div className="text-[10px]">TOTAL</div>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )} */}
                      {shouldShowFilters && (
                        <>
                          {/* MONTH BAR */}
                          <div className="flex justify-around items-center border-b-2 border-gray-300 bg-white">
                            {months.map((month, idx) => (
                              <button
                                key={`${month.month}-${idx}`}
                                onClick={() => handleMonthSelect(idx)}
                                className={`text-sm font-bold px-6 py-2 rounded-lg transition-all
            ${
              selectedMonthIdx === idx
                ? "text-indigo-700 bg-indigo-500/20"
                : "text-black hover:bg-gray-100"
            }`}
                              >
                                {month.monthName.slice(0, 3).toUpperCase()}
                              </button>
                            ))}
                          </div>

                          {/* WEEK BAR */}
                          {selectedMonthIdx != null && weeks.length > 0 && (
                            <div className="bg-gradient-to-r from-indigo-800 to-indigo-900 py-1 border-b-2 border-gray-300">
                              <div className="flex items-center gap-2 px-4 overflow-x-auto scrollbar-thin">
                                {weeks.map((week, idx) => {
                                  const isActive =
                                    selectedWeek &&
                                    typeof selectedWeek === "object" &&
                                    selectedWeek.startDate === week.startDate &&
                                    selectedWeek.endDate === week.endDate;

                                  return (
                                    <button
                                      key={`${week.startDate}-${idx}`}
                                      onClick={() => handleWeekSelect(week)}
                                      className={`text-xs font-bold px-4 py-2 rounded-lg whitespace-nowrap transition-all
                  ${
                    isActive
                      ? "bg-indigo-100 text-black"
                      : "bg-white/20 text-white hover:bg-white/30"
                  }`}
                                    >
                                      {week.label}
                                    </button>
                                  );
                                })}

                                {/* TOTAL */}
                                <button
                                  onClick={() => {
                                    handleMonthlyTotal();
                                    setSelectedWeek("TOTAL");
                                  }}
                                  className={`text-xs font-bold px-4 py-2 rounded-lg whitespace-nowrap transition-all
              ${
                selectedWeek === "TOTAL"
                  ? "bg-yellow-400 text-purple-800"
                  : "bg-yellow-400/30 text-yellow-100 hover:bg-yellow-400/50"
              }`}
                                >
                                  TOTAL
                                </button>

                                {/* CLEAR */}
                                {(selectedWeek || selectedMonthIdx != null) && (
                                  <button
                                    onClick={handleClearFilter}
                                    className="ml-auto text-xs font-semibold px-3 py-2 rounded-lg bg-white/20 text-white hover:bg-white/30"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {/* ✅ METRIC TABS */}
                      <div className="flex items-center gap-1 border-b-2 border-gray-300 bg-gradient-to-r from-indigo-800 to-indigo-900 py-1">
                        {showLeftArrow && (
                          <button
                            type="button"
                            onClick={scrollMetricsLeft}
                            className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 active:scale-95 transition"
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
                        {/* 
                      <div
                        ref={metricsTabsRef}
                        className="flex flex-1 justify-evenly gap-2 overflow-x-auto scrollbar-hide"
                      >
                        {currentMetricTabs.map((tab) => (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveMetric(tab.key)}
                            className={`flex-1 rounded-full px-5 py-1.5 transition flex items-center justify-center max-w-none ${
                              activeMetric === tab.key
                                ? "border-indigo-300 bg-gradient-to-r from-[#6362c5] via-[#998cff] to-[#6649ff] text-white shadow-sm"
                                : "border-slate-200 text-white hover:border-slate-300"
                            }`}
                          >
                            {tab.icon && (
                              <img
                                src={tab.icon}
                                alt={tab.label}
                                className="w-5 h-5 object-contain"
                                onError={(e) => {
                                  e.target.style.display = "none";
                                }}
                              />
                            )}
                          </button>
                        ))}
                      </div> */}
                        <div className="grid grid-cols-3 gap-2 w-full px-3">
                          {currentMetricTabs.map((tab) => {
                            const isActive = activeMetric === tab.key;

                            return (
                              <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveMetric(tab.key)}
                                className={`rounded-lg py-2 text-xs font-bold transition-all flex items-center justify-center
          ${
            isActive
              ? "bg-indigo-100 text-black"
              : "bg-white/20 text-white hover:bg-white/30"
          }`}
                              >
                                {tab.icon && (
                                  <img
                                    src={tab.icon}
                                    alt={tab.label}
                                    className="w-5 h-5 mr-1"
                                    onError={(e) => {
                                      e.target.style.display = "none";
                                    }}
                                  />
                                )}
                                {tab.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Right Arrow Indicator */}
                        {/* {showRightArrow && (
                        <button
                          type="button"
                          onClick={scrollMetricsRight}
                          className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 active:scale-95 transition"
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
                      )} */}
                      </div>

                      {/* ✅ LEADERBOARD TABLE */}
                      <div className="sm:mx-8 mt-2 px-2 pl-0 sm:px-8 py-0 overflow-auto">
                        <div className="sm:h-[70vh] inline-block min-w-full shadow rounded-lg">
                          <table
                            className="min-w-full leading-normal"
                            id="leaderboardTable"
                          >
                            <thead>
                              <tr>
                                <th className="px-6 py-2 border-2 border-gray-500 text-center text-xs font-bold text-yellow-600 uppercase tracking-wider">
                                  Rank
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-bold text-yellow-600 uppercase tracking-wider">
                                  Team
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-bold text-yellow-600 uppercase tracking-wider">
                                  {activeTab === "MR" ? "Player" : "Captain"}
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-bold text-yellow-600 uppercase tracking-wider">
                                  {formatMetricLabel}
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {leaderboardData.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan="4"
                                    className="px-6 py-8 text-center text-gray-500"
                                  >
                                    {isWeeklyView
                                      ? "No data available for selected period"
                                      : "No leaderboard data available"}
                                  </td>
                                </tr>
                              ) : (
                                leaderboardData.map((item, index) => {
                                  // Get rank from item
                                  const rank =
                                    typeof item?.rank === "object" &&
                                    item?.rank !== null
                                      ? item.rank.rank
                                      : item?.rank ?? index + 1;

                                  // Get team name
                                  const teamName =
                                    item?.teamName || item?.team || "-";

                                  // Get player/captain name
                                  const playerName =
                                    activeTab === "MR"
                                      ? item?.mrName ||
                                        item?.flmName ||
                                        item?.USERNAME ||
                                        item?.MrName ||
                                        "-"
                                      : item?.managerName ||
                                        item?.captainName ||
                                        "-";

                                  // Get metric value using helper function
                                  const metricValue = getMetricValue(item);

                                  return (
                                    <tr
                                      key={item._id || item?.id || index}
                                      className={`border ${
                                        index % 2 === 0
                                          ? "bg-indigo-200"
                                          : "bg-indigo-100"
                                      } hover:bg-indigo-300 transition-colors`}
                                    >
                                      <td className="px-6 py-2 text-center text-sm font-bold text-black">
                                        {rank}
                                      </td>
                                      <td className="px-10 py-2 text-left text-sm text-black capitalize">
                                        {teamName}
                                      </td>
                                      <td className="px-10 py-2 text-left text-sm text-black capitalize">
                                        {playerName}
                                      </td>
                                      <td className="px-10 py-2 text-center text-sm font-bold text-black">
                                        {metricValue?.toLocaleString() || 0}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* ✅ INFO BADGE */}
                      {isWeeklyView &&
                        selectedWeek &&
                        selectedWeek !== "TOTAL" &&
                        typeof selectedWeek === "object" && (
                          <div className="text-center mt-4 mb-4">
                            <span className="inline-block bg-purple-100 text-purple-800 text-xs font-semibold px-4 py-2 rounded-full">
                              {activeTab === "MR" ? "MR Rank" : "Team Rank"} -{" "}
                              {selectedMonth?.monthName || "Month"} -{" "}
                              {selectedWeek?.label || "Week"}
                              {selectedWeek?.startDate &&
                                selectedWeek?.endDate &&
                                ` (${selectedWeek.startDate} → ${selectedWeek.endDate})`}
                            </span>
                          </div>
                        )}

                      {selectedWeek === "TOTAL" && (
                        <div className="text-center mt-4 mb-4">
                          <span className="inline-block bg-yellow-100 text-yellow-800 text-xs font-semibold px-4 py-2 rounded-full">
                            {activeTab === "MR" ? "MR Rank" : "Team Rank"} -{" "}
                            {selectedMonth?.monthName || "Month"} - Monthly
                            Total
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        <Toaster />
      </div>
    </>
  );
};

export default Leaderboard;
