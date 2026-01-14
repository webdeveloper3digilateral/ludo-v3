import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { toast, Toaster } from 'react-hot-toast';
import { RotatingLines } from 'react-loader-spinner';
import Sidebar from '../components/Sidebar/Sidebar';
import Header from '../components/Header/Header';
import BackGroundImg from "../assets/bg.png";

const BASE_URL = import.meta.env.VITE_API_URL || "https://ludorx3.digilateral.com";

const playerMetricTabs = [
  { key: "points", label: "Points", icon: "../assets/gameAssets/Coin-homepage.png" },
  { key: "moves", label: "Moves", icon: "../gameAssets/moves.png" },
  { key: "home", label: "Home", icon: "../gameAssets/home.png" },
];

const teamMetricTabs = [
  { key: "points", label: "Points", icon: "/gameAssets/Coin-homepage.png" },
  { key: "moves", label: "Moves", icon: "/gameAssets/moves.png" },
  { key: "home", label: "Home", icon: "/gameAssets/home.png" },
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
  const pageName = 'Leaderboard';
  
  // Get user and token from localStorage
  const [user] = useState(() => {
    try {
      const stored = typeof globalThis.window !== "undefined"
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
  const [activeTab, setActiveTab] = useState('MR'); // 'MR' or 'TEAM'
  const [activeMetric, setActiveMetric] = useState('points');
  
  // Common States
  const [loading, setLoading] = useState(false);
  const [leaderboardData, setLeaderboardData] = useState([]);
  const [businessUnit, setBusinessUnit] = useState('');
  
  // Month/Week states
  // const [selectedMonth, setSelectedMonth] = useState('11');
  // const [selectedYear] = useState('2025');
  const [selectedWeek, setSelectedWeek] = useState(null);
  const [showWeekBar, setShowWeekBar] = useState(false);
  const [selectedMonthForWeeks, setSelectedMonthForWeeks] = useState(null);
  const [isWeeklyView, setIsWeeklyView] = useState(false);
  const [weekRangesWithDates, setWeekRangesWithDates] = useState([]);

  // ✅ NEW (same as Component-2)
const [filters, setFilters] = useState([]);
const [selectedYearIdx, setSelectedYearIdx] = useState(0);
const [selectedMonthIdx, setSelectedMonthIdx] = useState(null);

  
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
  
  const currentMetricTabs = activeTab === 'MR' ? playerMetricTabs : teamMetricTabs;
  const activeMetricConfig = metricConfigs[activeMetric] ?? metricConfigs.points;
  const activeMetricTab = currentMetricTabs.find((tab) => tab.key === activeMetric) ?? currentMetricTabs[0];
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
    
    const division = activeTab === 'MR' ? "player" : "team";
    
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
    if (division === "team" && typeof entry.rank === 'object' && entry.rank !== null) {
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
    
    return entry?.metricValue ??
      entry?.totalPoints ??
      entry?.diceRollBalance ??
      entry?.totalDiceRollBalance ??
      entry?.totalHomePawns ??
      0;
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
  filters[selectedYearIdx] ?? null;

const months =
  Array.isArray(selectedYear?.months) ? selectedYear.months : [];

const selectedMonth =
  selectedMonthIdx != null ? months[selectedMonthIdx] : null;

const weeks =
  Array.isArray(selectedMonth?.weeks) ? selectedMonth.weeks : [];



  // ✅ GET BUSINESS UNIT FROM LOCALSTORAGE
  useEffect(() => {
    const storedBusinessUnit = localStorage.getItem('BusinessUnit');
    if (storedBusinessUnit) {
      setBusinessUnit(storedBusinessUnit);
    }
  }, []);

  useEffect(() => {
  const fetchFilters = async () => {
    try {
      const { data } = await axios.get(
        `${BASE_URL}/api/flm/leaderboard/filters`
      );

      if (data?.success && Array.isArray(data.years)) {
        setFilters(data.years);

        // auto-select current financial year
        const now = new Date();
        const currentYear = now.getFullYear();
        const idx = data.years.findIndex(y => y.year === currentYear);
        setSelectedYearIdx(idx >= 0 ? idx : 0);
      }
    } catch (err) {
      console.error("Failed to load filters", err);
    }
  };

  fetchFilters();
}, []);


  // ✅ FETCH WEEK DATE RANGES FROM API
  useEffect(() => {
    const fetchWeekDateRanges = async () => {
      if (!token || !selectedMonthForWeeks) return;

      try {
        // Fetch filters to get week ranges
        const { data } = await axios.get(
          `${BASE_URL}/api/flm/leaderboard/filters`,
          {
            headers: {
              Authorization: token ? `Bearer ${token}` : undefined,
            },
          }
        );
        
        if (data?.success && Array.isArray(data.years) && data.years.length > 0) {
          // Find current year
          const currentDate = new Date();
          const currentMonth = currentDate.getMonth();
          const targetYear = currentDate.getFullYear();
          const yearIndex = data.years.findIndex((y) => y.year === targetYear);
          const selectedYearData = data.years[yearIndex >= 0 ? yearIndex : 0];
          
          if (selectedYearData && Array.isArray(selectedYearData.months)) {
            // Find the selected month
            const monthIndex = parseInt(selectedMonthForWeeks) - 1;
            const selectedMonthData = selectedYearData.months[monthIndex];
            
            if (selectedMonthData && Array.isArray(selectedMonthData.weeks)) {
              const updatedRanges = selectedMonthData.weeks.map((week) => ({
                label: week.label || '',
                week: week.weekNumber || week.week || null,
                dateRange: week.label || '',
                startDate: week.startDate || '',
                endDate: week.endDate || '',
              }));
              
              setWeekRangesWithDates(updatedRanges);
              return;
            }
          }
        }
        
        // Fallback to hardcoded weeks if API doesn't return data
        const weekNumbers = weekRangesForMonths[selectedMonthForWeeks] || [];
        const updatedRanges = weekNumbers.map((weekNum) => ({
          label: `Week ${weekNum}`,
          week: weekNum,
          dateRange: `Week ${weekNum}`,
        }));
        setWeekRangesWithDates(updatedRanges);
      } catch (error) {
        console.error('Error fetching week ranges:', error);
        // Fallback to hardcoded weeks
        const weekNumbers = weekRangesForMonths[selectedMonthForWeeks] || [];
        const updatedRanges = weekNumbers.map((weekNum) => ({
          label: `Week ${weekNum}`,
          week: weekNum,
          dateRange: `Week ${weekNum}`,
        }));
        setWeekRangesWithDates(updatedRanges);
      }
    };

    if (token && selectedMonthForWeeks) {
      fetchWeekDateRanges();
    }
  }, [token, selectedMonthForWeeks, activeTab]);

  // ✅ FETCH OVERALL DATA
  const fetchOverallData = async () => {
    if (!token || !isMetricSupported) return;
    
    try {
      setLoading(true);
      
      const params = new URLSearchParams();
      const division = activeTab === 'MR' ? "player" : "team";
      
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
        const entriesData = Array.isArray(response.data.data) ? response.data.data : [];
        setLeaderboardData(entriesData);
      } else {
        setLeaderboardData([]);
        toast.error(response.data?.message || 'Failed to fetch leaderboard');
      }
      setLoading(false);
    } catch (error) {
      console.error('Error fetching overall data:', error);
      toast.error('Failed to fetch leaderboard');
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

const handleMonthSelect = (idx) => {
  if (selectedMonthIdx === idx) {
    setSelectedMonthIdx(null);
    setSelectedWeek(null);
    setIsWeeklyView(false);
    fetchOverallData();
  } else {
    setSelectedMonthIdx(idx);
    setSelectedWeek(null);
  }
};



  // ✅ FETCH MONTHLY TOTAL
  const handleMonthlyTotal = async () => {
    if (!token || !isMetricSupported) return;
    
    try {
      setLoading(true);
      
      const params = new URLSearchParams();
      const division = activeTab === 'MR' ? "player" : "team";
      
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
      const year = parseInt(selectedYear);
      const month = parseInt(selectedMonth);
      const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
      const lastDay = new Date(year, month, 0).getDate();
      const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      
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
        const entriesData = Array.isArray(response.data.data) ? response.data.data : [];
        setLeaderboardData(entriesData);
        setIsWeeklyView(true);
        setSelectedWeek('TOTAL');
        setSelectedWeekFilter(null);
      } else {
        setLeaderboardData([]);
        toast.error(response.data?.message || 'Failed to fetch monthly total');
      }
      setLoading(false);
    } catch (error) {
      console.error('❌ Error fetching monthly total:', error);
      toast.error('Failed to fetch monthly total');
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

  // ✅ HANDLE WEEK SELECT
  const handleWeekSelect = (weekData) => {
    if (typeof weekData === 'object' && weekData !== null) {
      setSelectedWeek(weekData.week || weekData);
      // fetchWeeklyData(weekData);
    //   fetchWeeklyData(selectedWeek.weekNumber);
    const handleWeekSelect = (week) => {
  if (!week?.startDate || !week?.endDate) return;

  setSelectedWeek(week);
  fetchWeeklyData(week); // pass full object
};


    } else {
      // Fallback for old format
      const weekObj = weekRangesWithDates.find(w => w.week === weekData);
      if (weekObj) {
        setSelectedWeek(weekData);
        // fetchWeeklyData(weekObj);
        // fetchWeeklyData(selectedWeek.weekNumber);
        const handleWeekSelect = (week) => {
  if (!week?.startDate || !week?.endDate) return;

  setSelectedWeek(week);
  fetchWeeklyData(week); // pass full object
};


      }
    }
  };

  // ✅ HANDLE TAB CHANGE
  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setShowWeekBar(false);
    setSelectedMonthForWeeks(null);
    setIsWeeklyView(false);
    setSelectedWeek(null);
    setWeekRangesWithDates([]);
    setLeaderboardData([]);
    // Reset to points when switching tabs
    setActiveMetric('points');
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
    if (token && isMetricSupported) {
      fetchOverallData();
    }
  }, [token, activeTab, activeMetric, isMetricSupported]);

  return (
    <>
      <style>{SCROLLBAR_STYLES}</style>
      <div className="grid grid-cols-2 absolute max-h-[120vh]">
        <Sidebar />
      <div 
        className="sm:w-[85vw] w-[92vw] z-1 bg-white absolute sm:left-[210px] left-[10px] h-[100vh] sm:overflow-hidden"
        style={{ borderRadius: '80px' }}
      >
        <div className="h-[100px] mb-[-20px]">
          <Header pageName={pageName} />
        </div>

        <div className="w-full h-auto">
          <div
            style={{ 
              backgroundImage: `url(${BackGroundImg})`, 
              backgroundBlendMode: 'overlay' 
            }}
            className="border-pink-500 border-2 bg-cover bg-no-repeat mx-auto max-w-screen sm:w-[80vw] relative sm:left-[10px] sm:bottom-5"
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
  <div className="flex justify-around items-center border-b-2 border-gray-300">
    
    {[
      { key: "MR", label: "MR Rank" },
      { key: "TEAM", label: "Team Rank" },
    ].map((tab) => (
      <button
        key={tab.key}
        onClick={() => handleTabChange(tab.key)}
        className={`text-sm font-bold px-6 py-2 transition-all uppercase
          ${
            activeTab === tab.key
              ? "text-pink-500"
              : "text-black"
          }`}
      >
        {tab.label}
      </button>
    ))}
  </div>
{/* </div> */}



                    {/* ✅ MONTHLY HEADER BAR */}
                    <div className="flex justify-around items-center border-b-2 border-gray-300">
                      {/* {months.map((month) => (
                        <button
                          key={month.value}
                          onClick={() => handleMonthClick(month.value)}
                          className={`text-sm font-bold px-6 py-2 rounded-lg transition-all ${
                            selectedMonthForWeeks === month.value && showWeekBar
                              ? 'text-pink-500 bg-pink-500 bg-opacity-20'
                              : 'text-black hover:bg-white hover:bg-opacity-10'
                          }`}
                        >
                          {month.name}
                        </button>
                      ))} */}
                      {months.map((month, idx) => (
  <button
  onClick={() => handleMonthSelect(idx)}
  className={`text-sm font-bold px-6 py-2 ${
    selectedMonthIdx === idx ? "text-pink-500" : "text-black"
  }`}
>
  {month.monthName.slice(0, 3).toUpperCase()}
</button>

))}

                    </div>

                    {/* ✅ WEEKLY HEADER BAR */}
                    {/* {showWeekBar && (
                      <div className="bg-gradient-to-r from-pink-600 to-purple-600 py-1 border-b-2 border-gray-300">
                        <div className="flex items-center px-4 overflow-x-auto scrollbar-thin justify-around scrollbar-thumb-purple-400 scrollbar-track-gray-200">
                          {weekRangesWithDates.map((range, idx) => (
                            <button
                              key={range.week || idx}
                              onClick={() => handleWeekSelect(range)}
                              className={`text-xs font-bold px-4 py-2 rounded-lg whitespace-nowrap transition-all ${
                                selectedWeek === range.week || selectedWeek === range
                                  ? 'bg-pink-100 text-black'
                                  : 'bg-white bg-opacity-10 text-white hover:bg-opacity-20'
                              }`}
                            >
                              {range.dateRange || range.label || `Week ${range.week || idx + 1}`}
                            </button>
                          ))}

                          <button
                            onClick={handleMonthlyTotal}
                            className={`text-xs font-bold px-4 py-2 rounded-lg whitespace-nowrap transition-all ${
                              selectedWeek === 'TOTAL'
                                ? 'bg-yellow-400 text-purple-800'
                                : 'bg-yellow-400 bg-opacity-30 text-yellow-100 hover:bg-opacity-50'
                            }`}
                          >
                            TOTAL
                          </button>
                        </div>
                      </div>
                    )} */}
                    {selectedMonthIdx != null && weeks.length > 0 && (
  <div className="flex overflow-x-auto">
    {weeks.map((week) => (
      <button
        key={week.startDate}
        onClick={() => handleWeekSelect(week)}

        className={`px-4 py-2 text-xs ${
          selectedWeek === week
            ? "bg-pink-100 text-black"
            : "text-black"
        }`}
      >
        {week.label}
      </button>
    ))}

    <button
      onClick={() => {
  handleMonthlyTotal();
  setSelectedWeek("TOTAL");
}}

    >
      TOTAL
    </button>
  </div>
)}

                    
                    {/* ✅ METRIC TABS */}
                    <div className="flex items-center gap-1 border-b-2 border-gray-300 bg-gradient-to-r from-pink-600 to-purple-600 py-1">
                      {/* Left Arrow Indicator */}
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

                      <div
                        ref={metricsTabsRef}
                        className="flex justify-evenly gap-2 overflow-x-auto scrollbar-hide"
                      >
                        {currentMetricTabs.map((tab) => (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveMetric(tab.key)}
                            className={`flex-shrink-0 rounded-full px-5 py-1.5 transition flex items-center justify-center ${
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
                      </div>

                      {/* Right Arrow Indicator */}
                      {showRightArrow && (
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
                      )}
                    </div>

                    {/* ✅ LEADERBOARD TABLE */}
                    <div className="sm:mx-8 mt-2 px-2 pl-0 sm:px-8 py-0 overflow-auto">
                      <div className="sm:h-[70vh] inline-block min-w-full shadow rounded-lg">
                        <table className="min-w-full leading-normal" id="leaderboardTable">
                          <thead>
                            <tr>
                              <th className="px-6 py-2 border-2 border-gray-500 text-center text-xs font-bold text-yellow-600 uppercase tracking-wider">
                                Rank
                              </th>
                              <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-bold text-yellow-600 uppercase tracking-wider">
                                Team
                              </th>
                              <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-bold text-yellow-600 uppercase tracking-wider">
                                {activeTab === 'MR' ? 'Player' : 'Captain'}
                              </th>
                              <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-bold text-yellow-600 uppercase tracking-wider">
                                {formatMetricLabel}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {leaderboardData.length === 0 ? (
                              <tr>
                                <td colSpan="4" className="px-6 py-8 text-center text-gray-500">
                                  {isWeeklyView 
                                    ? 'No data available for selected period'
                                    : 'No leaderboard data available'}
                                </td>
                              </tr>
                            ) : (
                              leaderboardData.map((item, index) => {
                                // Get rank from item
                                const rank = typeof item?.rank === "object" && item?.rank !== null
                                  ? item.rank.rank
                                  : item?.rank ?? index + 1;
                                
                                // Get team name
                                const teamName = item?.teamName || item?.team || '-';
                                
                                // Get player/captain name
                                const playerName = activeTab === 'MR'
                                  ? (item?.mrName || item?.flmName || item?.USERNAME || item?.MrName || '-')
                                  : (item?.managerName || item?.captainName || '-');
                                
                                // Get metric value using helper function
                                const metricValue = getMetricValue(item);
                                
                                return (
                                  <tr
                                    key={item._id || item?.id || index}
                                    className={`border ${
                                      index % 2 === 0 ? 'bg-pink-200' : 'bg-pink-100'
                                    } hover:bg-pink-300 transition-colors`}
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
                    {isWeeklyView && selectedWeek && selectedWeek !== 'TOTAL' && (
                      <div className="text-center mt-4 mb-4">
                        <span className="inline-block bg-purple-100 text-purple-800 text-xs font-semibold px-4 py-2 rounded-full">
                          {activeTab === 'MR' ? 'MR Rank' : 'Team Rank'} - {months.find(m => m.value === selectedMonth)?.name} - Week {selectedWeek}
                          {weekRangesWithDates.find(w => w.week === selectedWeek)?.dateRange && 
                            ` (${weekRangesWithDates.find(w => w.week === selectedWeek)?.dateRange})`
                          }
                        </span>
                      </div>
                    )}

                    {selectedWeek === 'TOTAL' && (
                      <div className="text-center mt-4 mb-4">
                        <span className="inline-block bg-yellow-100 text-yellow-800 text-xs font-semibold px-4 py-2 rounded-full">
                          {activeTab === 'MR' ? 'MR Rank' : 'Team Rank'} - {months.find(m => m.value === selectedMonth)?.name} - Monthly Total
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
