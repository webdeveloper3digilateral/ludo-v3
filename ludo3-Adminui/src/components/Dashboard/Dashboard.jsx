import React, { useEffect, useState } from "react";
import Header from "../Header/Header";
import Sidebar from "../Sidebar/Sidebar";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { Chart } from "react-google-charts";
import BackGroundImg from "../../assets/bg.png";
import RxplLogo from "../../assets/LUDO_PNG_LOGOO.png";
import BlueLogo from "/LogoBlue.png";
import PlayerImg from "../../assets/playerImg.png";
import { FaEye } from "react-icons/fa";
import { io } from "socket.io-client";
import toast from "react-hot-toast";

const BASE_URL = import.meta.env.VITE_API_URL || "https://ludorx3.digilateral.com";

const Dashboard = () => {
  const pageName = "Dashboard";
  const { id: userId } = useParams();
  const navigate = useNavigate();
  
  // Fallback to localStorage if userId from params is null/undefined
  // Try UserId first, then parse user object, then use id or adminId from user
  const getUserIdFromStorage = () => {
    const storedUserId = localStorage.getItem("UserId");
    if (storedUserId) return storedUserId;
    
    const userStr = localStorage.getItem("user");
    if (userStr) {
      try {
        const user = JSON.parse(userStr);
        return user.adminId || user.id || null;
      } catch (e) {
        console.error("Error parsing user from localStorage:", e);
      }
    }
    return null;
  };
  
  const effectiveUserId = userId || getUserIdFromStorage();

  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState("all");
  
  // Legacy state for backward compatibility with existing UI
  const [highestTeamScore, setHighestTeamScore] = useState({});
  const [lowestTeamScore, setLowestTeamScore] = useState({});
  const [totalRuns, setTotalRuns] = useState({});
  const [topRunScorer, setTopRunScorer] = useState({ USERNAME: '', TotalScore: 0, TEAMNAME: '' });
  const [halfCenturies, setHalfCenturies] = useState({});
  const [Centuries, setCenturies] = useState({});
  const [bestScore, setBestScore] = useState({ USERNAME: '', BestScore: 0, TEAMNAME: '' });
  const [mostNoOfMatchesByTeam, setMostNoOfMatchesByTeam] = useState({});
  const [totalSixes, setTotalSixes] = useState({});
  const [totalFours, setTotalFours] = useState({});

  const [highestteamLogoSrc, setHighestTeamLogSrc] = useState(null);
  const [lowestteamLogoSrc, setLowestTeamLogSrc] = useState(null);
  const [mostNoOfMathestByTeamSrc, setMostNoOfMatchesByTeamSrc] =
    useState(null);
  const [tableTopperTeamSrc, setTableTopperTeamSrc] = useState(null);

  const [rankData, setRankData] = useState([]);

  const [tableTopperTeam, setTableTopperTeam] = useState([]);
  const [liveUser, setLiveUser] = useState(null);
  const [last30min, setLast30min] = useState(null);
  const [last1hrs, setLast1hrs] = useState(null);
  const [last2hrs, setLast2hrs] = useState(null);
  const [last4hrs, setLast4hrs] = useState(null);

  const BusinessUnit = localStorage.getItem("BusinessUnit");
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  // const socketServerURL = "http://192.168.1.6"; // Replace with your server URL
  const socketServerURL = "https://ludorx3.digilateral.com"; // Replace with your server URL
  useEffect(() => {
    const loadLogo = async () => {
      const teamName = dashboardData?.teams?.highest?.teamName || highestTeamScore?.team;

      if (teamName) {
        try {
          // Try to load from public/teamLogo folder first
          const logoFileName = teamName.replace(/\s+/g, "").replace(/[^a-zA-Z0-9]/g, "");
          const logoPath = `/teamLogo/${logoFileName}.png`;
          setHighestTeamLogSrc(logoPath);
          
          // Fallback to imported logos if needed
          if (teamName in teamLogos) {
            try {
              const logo = await teamLogos[teamName]();
              setHighestTeamLogSrc(logo.default);
            } catch (error) {
              // Keep the public folder path as fallback
            }
          }
        } catch (error) {
          console.error("Failed to load team logo:", error);
        }
      }
    };

    loadLogo();
  }, [dashboardData, highestTeamScore]);

  useEffect(() => {
    const loadLogo = async () => {
      const teamName = dashboardData?.teams?.lowest?.teamName || lowestTeamScore?.team;

      if (teamName) {
        try {
          // Try to load from public/teamLogo folder first
          const logoFileName = teamName.replace(/\s+/g, "").replace(/[^a-zA-Z0-9]/g, "");
          const logoPath = `/teamLogo/${logoFileName}.png`;
          setLowestTeamLogSrc(logoPath);
          
          // Fallback to imported logos if needed
          if (teamName in teamLogos) {
            try {
              const logo = await teamLogos[teamName]();
              setLowestTeamLogSrc(logo.default);
            } catch (error) {
              // Keep the public folder path as fallback
            }
          }
        } catch (error) {
          console.error("Failed to load team logo:", error);
        }
      }
    };

    loadLogo();
  }, [dashboardData, lowestTeamScore]);

  useEffect(() => {
    const loadLogo = async () => {
      const { TeamName } = mostNoOfMatchesByTeam;

      if (TeamName in teamLogos) {
        try {
          const logo = await teamLogos[TeamName]();
          setMostNoOfMatchesByTeamSrc(logo.default); // Dynamic imports return an object with a `default` property.
        } catch (error) {
          console.error("Failed to load team logo:", error);
        }
      }
    };

    loadLogo();
  }, [mostNoOfMatchesByTeam]);

  useEffect(() => {
    const loadLogo = async () => {
      const { TeamName } = tableTopperTeam;

      if (TeamName in teamLogos) {
        try {
          const logo = await teamLogos[TeamName]();
          setTableTopperTeamSrc(logo.default); // Dynamic imports return an object with a `default` property.
        } catch (error) {
          console.error("Failed to load team logo:", error);
        }
      }
    };

    loadLogo();
  }, [tableTopperTeam]);

  // Fetch dashboard data from new API
  const fetchDashboardStats = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");

      const params = new URLSearchParams({
        adminId: user.id || user.adminId || effectiveUserId || "",
        type: selectedType,
      });

      const response = await axios.get(
        `${BASE_URL}/api/admin/dashboard?${params}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        setDashboardData(response.data.data);
        
        // Map new API data to existing state for backward compatibility
        const { teams, mrs, summary } = response.data.data;
        
        // Update highest and lowest team scores
        if (teams?.highest) {
          setHighestTeamScore({
            team: teams.highest.teamName,
            score: teams.highest.totalPoints
          });
        }
        
        if (teams?.lowest) {
          setLowestTeamScore({
            team: teams.lowest.teamName,
            score: teams.lowest.totalPoints
          });
        }
        
        // Update rank data
        if (teams?.ranking) {
          setRankData(teams.ranking.map(team => ({
            TeamName: team.teamName,
            teamScore: team.totalPoints
          })));
        }
        
        // Update top run scorer (highest total points)
        if (mrs?.top) {
          setTopRunScorer({
            USERNAME: mrs.top.mrName,
            TotalScore: parseInt(mrs.top.totalPoints) || 0,
            TEAMNAME: mrs.top.teamName
          });
        }
        
        // Update best scorer (highest average points from ranking, but display total points)
        if (mrs?.ranking && mrs.ranking.length > 0) {
          // Find MR with highest average points
          const bestScorer = mrs.ranking.reduce((max, current) => {
            const currentAvg = parseFloat(current.avgPoints) || 0;
            const maxAvg = parseFloat(max.avgPoints) || 0;
            return currentAvg > maxAvg ? current : max;
          });
          
          setBestScore({
            USERNAME: bestScorer.mrName,
            BestScore: parseInt(bestScorer.totalPoints) || 0,
            TEAMNAME: bestScorer.teamName
          });
        } else if (mrs?.top) {
          // Fallback to top scorer if ranking not available
          setBestScore({
            USERNAME: mrs.top.mrName,
            BestScore: parseInt(mrs.top.totalPoints) || 0,
            TEAMNAME: mrs.top.teamName
          });
        }
        
        // Update table topper team
        if (teams?.ranking?.[0]) {
          setTableTopperTeam({
            TeamName: teams.ranking[0].teamName,
            totalPoints: teams.ranking[0].totalPoints
          });
        }
        
        // Update total runs/points
        if (summary?.totalPoints) {
          setTotalRuns({ TotalRuns: summary.totalPoints });
        }
      }
    } catch (error) {
      console.error("Error fetching dashboard stats:", error);
      toast.error("Failed to fetch dashboard data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardStats();
  }, [selectedType]);

  useEffect(() => {
    const fetchTotalRuns = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/admin/totalRuns`
        );
        setTotalRuns(response.data.data);
      } catch (error) {
        console.log(error);
      }
    };

    fetchTotalRuns();
  }, []);

  // Top run scorer is now handled in fetchDashboardStats from mrs.top

  useEffect(() => {
    const fetchTotalHalfCenturies = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/admin/totalHalfCenturiesCount`
        );
        setHalfCenturies(response.data.data);
      } catch (error) {
        console.log(error);
      }
    };

    fetchTotalHalfCenturies();
  }, []);

  useEffect(() => {
    const fetchTotalCenturies = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/admin/totalCenturiesCount`
        );
        setCenturies(response.data.data);
      } catch (error) {
        console.log(error);
      }
    };

    fetchTotalCenturies();
  }, []);

  // Best scorer is now handled in fetchDashboardStats from mrs.ranking (highest avgPoints)

  useEffect(() => {
    const fetchMostNoOfMatchesByTeam = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/admin/getMostNoOfMatchesByTeam`
        );
        setMostNoOfMatchesByTeam(response.data);
      } catch (error) {
        console.log(error);
      }
    };

    fetchMostNoOfMatchesByTeam();
  }, []);

  useEffect(() => {
    const fetchTopTeam = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/admin/getAllTeamRank`
        );
        setTableTopperTeam(response.data.data[0]);
      } catch (error) {
        console.log(error);
      }
    };

    fetchTopTeam();
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/admin/getAllTeamRank`
        );
        if (response.data.success) {
          setRankData(response.data.data);
        }
      } catch (error) {
        console.log(error);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const fetchTotalSixes = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/admin/getTotalSixes`
        );
        setTotalSixes(response.data.data);
      } catch (error) {
        console.log(error);
      }
    };

    fetchTotalSixes();
  }, []);

  useEffect(() => {
    const fetchTotalFours = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/admin/getTotalFours`
        );
        setTotalFours(response.data.data);
      } catch (error) {
        console.log(error);
      }
    };

    fetchTotalFours();
  }, []);

  const chartData = [
    ["Type", "Count"], // Labels
    ["Fours", totalFours.TotalFours], // Data for Fours
    ["Sixes", totalSixes.TotalSixes], // Data for Sixes
  ];

  const chartOptions = {
    pieHole: 0.8, // This creates the donut effect
    is3D: false,
    colors: ["#8c0050", "#ff8aa0"], // Custom colors for slices
    backgroundColor: "transparent",
    chartArea: {
      width: "90%",
      height: "90%",
    },
    legend: {
      position: "top",
      alignment: "center",
      textStyle: {
        color: "#233238",
        fontSize: 14,
      },
    },
    pieSliceText: "none",
  };

  const teamLogos = {
    "Delhi Fighters": () =>
      import("../../assets/50 & 100 Logo/100x100/DelhiFighters copy.png"),
    "Gujarat Commandos": () =>
      import("../../assets/50 & 100 Logo/100x100/GujaratCommandos copy.png"),
    "Mumbai Runners": () =>
      import("../../assets/50 & 100 Logo/100x100/MumbaiRunners copy.png"),
    "Chennai Superstars": () =>
      import("../../assets/50 & 100 Logo/100x100/ChennaiSuperstars copy.png"),
    "Kolkata Invincibles": () =>
      import("../../assets/50 & 100 Logo/100x100/KolkataInvincibles copy.png"),
    "Bangalore Indians": () =>
      import("../../assets/50 & 100 Logo/100x100/BangaloreIndians copy.png"),
    "Guwahati Champions": () =>
      import("../../assets/50 & 100 Logo/100x100/GuwahatiChampions copy.png"),
    "Andhra Blasters": () =>
      import("../../assets/50 & 100 Logo/100x100/AndhraBlasters copy.png"),
    "Kerala Riders": () =>
      import("../../assets/50 & 100 Logo/100x100/KeralaRiders copy.png"),
    "Patna Kings": () =>
      import("../../assets/50 & 100 Logo/100x100/PatnaKings copy.png"),
    "Pune Warriors": () =>
      import("../../assets/50 & 100 Logo/100x100/PuneWarriors copy.png"),
    "Punjab Giants": () =>
      import("../../assets/50 & 100 Logo/100x100/PunjabGiants copy.png"),
    "Raipur Challengers": () =>
      import("../../assets/50 & 100 Logo/100x100/RaipurChallengers copy.png"),
    "Rajasthan Stormers": () =>
      import("../../assets/50 & 100 Logo/100x100/RajasthanStormers copy.png"),
    "Ranchi Daredevils": () =>
      import("../../assets/50 & 100 Logo/100x100/RanchiDaredevils copy.png"),
    "Hyderabad Nawabs": () =>
      import("../../assets/50 & 100 Logo/100x100/HyderabadNawabs copy.png"),
    "Lucknow Royals": () =>
      import("../../assets/50 & 100 Logo/100x100/LucknowRoyals copy.png"),
    "Nagpur Legends": () =>
      import("../../assets/50 & 100 Logo/100x100/NagpurLegends copy.png"),
    "Bhopal Titans": () =>
      import("../../assets/50 & 100 Logo/100x100/BhopalTitans copy.png"),
    "Cuttack Gladiators": () =>
      import("../../assets/50 & 100 Logo/100x100/CuttackGladiators copy.png"),
  };

  useEffect(() => {
    // Fetch initial live user count from REST API
    const getLiveUser = async () => {
      try {
        const response = await axios.get(
          `${socketServerURL}/api/getLiveUserCount`
        );
        setLiveUser(response.data.data[0].LiveUser);
      } catch (error) {
        console.log(error);
      }
    };
    getLiveUser();

    // Establish WebSocket connection
    const socket = io(socketServerURL);

    // Listen for real-time updates
    socket.on("LiveUser_Count", (data) => {
      console.log("Live User Count:", data);
      setLiveUser(data.LiveUser); // Update live user count from WebSocket data
    });

    // Cleanup on component unmount
    return () => {
      socket.disconnect();
    };
  }, [socketServerURL]);

  useEffect(()=>{
    const getAllUserCount = async () => {
      try {
        const response = await axios.get(
          `${BASE_URL}/api/admin/getUserCountLiveAccordingToTime`
        );
        setLast30min(response.data.last30Minutes.length);
        setLast1hrs(response.data.last1Hour.length);
        setLast2hrs(response.data.last2Hours.length);
        setLast4hrs(response.data.last4Hours.length);
      } catch (error) {
        console.log(error);
      }
    }

    getAllUserCount()
  },[socketServerURL])

  const handleNavigateToLive = () =>{
    navigate(`/LiveUser/${effectiveUserId}`);
  }

  const handleNavigateToLast30min = () =>{
    navigate(`/LiveUser/${effectiveUserId}`,{ state: { data: "last30min" } });
  }

  const handleNavigateToLast1hrs = () =>{
    navigate(`/LiveUser/${effectiveUserId}`,{ state: { data: "last1hour" } });
  }

  const handleNavigateToLast2hrs = () =>{
    navigate(`/LiveUser/${effectiveUserId}`,{ state: { data: "last2hour" } });
  }

  const handleNavigateToLast4hrs = () =>{
    navigate(`/LiveUser/${effectiveUserId}`,{ state: { data: "last4hour" } });
  }
 console.log("dahsboard seeeee:", rankData);
  return (
    <>
      <div className="grid grid-cols-2 absolute max-h-[110vh] ">
        <Sidebar />

        <div
          className="sm:w-[82vw] w-[92vw]  z-1 bg-white  absolute  sm:left-[230px] left-[10px] h-[105vh] sm:overflow-hidden"
          style={{ borderRadius: "80px" }}
        >
          <div className="h-[100px] mb-[-30px]">
            <Header pageName={pageName} />
          </div>

          {/* <nav className="block w-full max-w-full bg-transparent text-white shadow-none rounded-xl transition-all px-0 py-1">
            <div className="flex flex-col-reverse justify-between gap-6 md:flex-row md:items-center">
              <div className="capitalize relative top-[-10px] sm:left-[45px] left-[49px] w-[70vw] sm:w-[80vw]">
                bg-[url('../../assets/bg.jpg')] bg-contain bg-center
              </div>
            </div>
          </nav> */}
          <div className="sm:mt-[0px] mt-[40px]  w-full h-auto ">
            <div className="mb-0 sm:grid-cols-2 w-[30vw] sm:w-[80vw] grid gap-y-10 gap-0 grid-cols-1 relative sm:left-[45px] left-[45px]">
              <div className="mb-0 sm:grid-cols-3 w-[30vw] sm:w-[80vw] grid gap-y-10 gap-0 grid-cols-1 relative sm:left-[45px] left-[45px]"></div>
            </div>

            <div
  style={{
    backgroundImage: `url(${BackGroundImg})`,
    backgroundBlendMode: "overlay",
  }}
  className="bg-cover bg-no-repeat mx-auto max-w-screen sm:w-[80vw] relative sm:left-[10px]"
>
  <div className="overflow-y-auto max-h-screen sm:w-full w-full shadow-md overflow-hidden">
    <div className="overflow-x-auto">
      <div className="overflow-hidden">
        {/* Main Grid: 2 columns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
          {/* LEFT COLUMN: Best Score & Lowest Score */}
          <div className="flex flex-col gap-1">
            {/* Best Score By Team */}
            <div className="w-full p-2 border-indigo-800 border-2 shadow-md text-center">
              <div className="flex items-center justify-evenly w-full">
                <div className="flex flex-col items-center justify-center">
                  {highestteamLogoSrc ? (
                    <>
                      <img
                        src={highestteamLogoSrc}
                        alt={`${dashboardData?.teams?.highest?.teamName || highestTeamScore.team}`}
                        className="w-[100px] h-[100px] object-contain"
                        onError={(e) => {
                          // Hide logo if it fails to load, team name will still show
                          e.target.style.display = "none";
                        }}
                      />
                      <p className="text-[16px] font-custom font-bold text-indigo-800">
                        {dashboardData?.teams?.highest?.teamName || highestTeamScore?.team || rankData[0]?.TeamName || "N/A"}
                      </p>
                    </>
                  ) : (
                    <p className="text-[20px] font-custom font-bold text-indigo-800">
                      {dashboardData?.teams?.highest?.teamName || highestTeamScore?.team || rankData[0]?.TeamName || "N/A"}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-center text-center">
                  <h1 className="sm:text-[15px] w-20 text-sm font-bold text-gray-500">
                    Best Score By Team
                  </h1>
                  <p className="text-[18px] font-custom font-bold text-indigo-800">
                    {dashboardData?.teams?.highest?.totalPoints || rankData[0]?.teamScore || 0}
                  </p>
                </div>
              </div>
            </div>

            {/* Lowest Score By Team */}
            <div className="w-full p-2 border-indigo-800 border-2 shadow-md text-center">
              <div className="flex items-center justify-evenly w-full">
                <div className="flex flex-col items-center justify-center">
                  {lowestteamLogoSrc ? (
                    <>
                      <img
                        src={lowestteamLogoSrc}
                        alt={`${dashboardData?.teams?.lowest?.teamName || lowestTeamScore.team}`}
                        className="w-[100px] h-[100px] object-contain"
                        onError={(e) => {
                          // Hide logo if it fails to load, team name will still show
                          e.target.style.display = "none";
                        }}
                      />
                      <p className="text-[16px] font-custom font-bold text-indigo-800">
                        {dashboardData?.teams?.lowest?.teamName || lowestTeamScore?.team || rankData[3]?.TeamName || "N/A"}
                      </p>
                    </>
                  ) : (
                    <p className="text-[20px] font-custom font-bold text-indigo-800">
                      {dashboardData?.teams?.lowest?.teamName || lowestTeamScore?.team || rankData[3]?.TeamName || "N/A"}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-center text-center">
                  <h1 className="sm:text-[15px] w-[100px] text-sm font-bold text-gray-500">
                    Lowest Score By Team
                  </h1>
                  <p className="text-[18px] font-custom font-bold text-indigo-800">
                    {dashboardData?.teams?.lowest?.totalPoints || rankData[3]?.teamScore || 0}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Total Points & Top Run Scorer */}
          <div className="flex flex-col gap-1">
            {/* Total Points */}
            <div className="w-full p-3 border-indigo-800 border-2 shadow-md text-center">
              <div className="flex items-center justify-evenly w-full">
                <div className="flex items-center pt-0">
                  <img
                    src={BlueLogo}
                    alt="logo"
                    width="200px"
                    height="220px"
                  />
                </div>

                <div className="flex flex-col gap-1 items-center text-center">
                  <h1 className="sm:text-[15px] text-sm font-bold text-gray-500">
                    Total Score
                  </h1>
                  <p className="text-[18px] font-custom font-bold text-indigo-800">
                    {dashboardData?.summary?.totalPoints || (BusinessUnit === "DIGI" ? totalRuns.TotalRuns : totalFours.TotalFours * 4 + totalSixes.TotalSixes * 6) || 0}
                  </p>
                </div>
              </div>
            </div>

            {/* Top Run Scorer */}
            <div className="w-full p-3 border-indigo-800 border-2 shadow-md text-center">
              <div className="flex items-center justify-evenly w-full">
                <div className="flex flex-col items-center text-center">
                  <h1 className="sm:text-[15px] mb-4 text-sm font-bold text-gray-500">
                    Top Scorer
                  </h1>
                  <h1 className="sm:text-[18px] text-sm font-custom font-bold text-indigo-800">
                    {topRunScorer?.USERNAME || 'N/A'}
                  </h1>
                  <p className="text-[18px] font-custom font-bold text-indigo-800">
                    {topRunScorer?.TotalScore || 0}
                  </p>
                  <h1 className="sm:text-[10px] text-sm font-custom font-bold text-indigo-800">
                    {topRunScorer?.TEAMNAME || 'N/A'}
                  </h1>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Optional: Most Matches by Team (if DIGI) - Full width below */}
        {BusinessUnit === "DIGI" && (
          <div className="w-full p-3 mt-1 border-indigo-800 border-2 shadow-md text-center">
            <div className="flex items-center justify-evenly w-full">
              <div className="flex items-center">
                {mostNoOfMathestByTeamSrc ? (
                  <img
                    src={mostNoOfMathestByTeamSrc}
                    alt={`${mostNoOfMatchesByTeam.TeamName}`}
                  />
                ) : (
                  <p className="text-[20px] font-custom font-bold text-indigo-800">
                    {mostNoOfMatchesByTeam.TeamName}
                  </p>
                )}
              </div>

              <div className="flex flex-col items-center text-center">
                <h1 className="sm:text-[15px] w-[160px] text-sm font-bold text-gray-500">
                  Most nos of Matches by team
                </h1>
                <p className="text-[18px] font-custom font-bold text-indigo-800">
                  {mostNoOfMatchesByTeam.highestMatchesCount}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Summary and Top 10 Players Tables */}
        <div className="sm:flex gap-1 mt-1">
          {/* Table Topper (if DIGI) */}
          {BusinessUnit === "DIGI" && (
            <div className="w-full sm:w-[25%]">
              <div className="w-full p-2 border-indigo-800 border-2 shadow-md text-center">
                <h1 className="sm:text-[15px] text-sm font-bold text-gray-500">
                  Table Topper
                </h1>
                <div className="flex items-center justify-center">
                  {tableTopperTeamSrc ? (
                    <img
                      src={tableTopperTeamSrc}
                      alt={`${dashboardData?.teams?.ranking?.[0]?.teamName || tableTopperTeam?.TeamName}`}
                    />
                  ) : (
                    <p className="text-[20px] font-custom font-bold text-indigo-800">
                      {dashboardData?.teams?.ranking?.[0]?.teamName || tableTopperTeam?.TeamName || "N/A"}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Summary Table */}
          <div className={`w-full ${BusinessUnit === "DIGI" ? "sm:w-[37.5%]" : "sm:w-[50%]"} p-3 border-indigo-800 border-2 shadow-md text-center`}>
            <h1 className="sm:text-[15px] text-sm font-bold text-gray-500">
              Summary
            </h1>
            <div className="flex justify-center items-center">
              <div className="sm:overflow-y-auto sm:overflow-x-hidden h-[300px]">
                <table className="w-full leading-normal sm:block" id="doctorTable">
                  <thead>
                    <tr>
                      <th className="px-10 py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Rk
                      </th>
                      <th className="px-[120px] py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        TEAMS
                      </th>
                      <th className="px-10 py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        SCORE
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dashboardData?.teams?.ranking || rankData).map((item, index) => {
                      const teamName = item.TeamName || item.teamName;
                      const teamScore = item.teamScore || item.totalPoints;
                      return (
                        <tr key={index} className="border bg-indigo-200 even:bg-indigo-100">
                          <td className="px-18 py-1 text-center font-custom text-sm text-black">
                            {index + 1}
                          </td>
                          <td className="px-18 py-1 text-center font-custom text-sm text-black">
                            {teamName}
                          </td>
                          <td className="px-18 py-1 text-center font-custom text-sm text-black">
                            {teamScore}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Top 10 Players Table */}
          <div className={`w-full ${BusinessUnit === "DIGI" ? "sm:w-[37.5%]" : "sm:w-[50%]"} p-3 border-indigo-800 border-2 shadow-md text-center`}>
            <h1 className="sm:text-[15px] text-sm font-bold text-gray-500">
              Top 10 Players
            </h1>
            <div className="flex justify-center items-center">
              <div className="sm:overflow-y-auto sm:overflow-x-hidden h-[300px]">
                <table className="w-full leading-normal sm:block" id="topPlayersTable">
                  <thead>
                    <tr>
                      <th className="px-3 py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Rk
                      </th>
                      <th className="px-[100px] py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Player
                      </th>
                      <th className="px-[80px] py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Team
                      </th>
                      <th className="px-10 py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Score
                      </th>
                      <th className="px-10 py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Uploads
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dashboardData?.mrs?.top10 || []).map((player, index) => (
                      <tr key={player.mrId || index} className="border bg-indigo-200 even:bg-indigo-100">
                        <td className="px-18 py-1 text-center font-custom text-sm text-black">
                          {index + 1}
                        </td>
                        <td className="px-18 py-1 text-center font-custom text-sm text-black">
                          {player.mrName || 'N/A'}
                        </td>
                        <td className="px-18 py-1 text-center font-custom text-sm text-black">
                          {player.teamName || 'N/A'}
                        </td>
                        <td className="px-18 py-1 text-center font-custom text-sm text-black">
                          {player.totalPoints || 0}
                        </td>
                        <td className="px-18 py-1 text-center font-custom text-sm text-black">
                          {player.totalUploads || 0}
                        </td>
                      </tr>
                    ))}
                    {(!dashboardData?.mrs?.top10 || dashboardData.mrs.top10.length === 0) && (
                      <tr>
                        <td colSpan="5" className="px-18 py-4 text-center font-custom text-sm text-gray-500">
                          No players data available
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

          </div>

          {/* // new Ui ends  */}
        </div>
      </div>
    </>
  );
};

export default Dashboard;
