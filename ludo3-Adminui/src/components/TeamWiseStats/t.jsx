import React, { useEffect, useState } from "react";
import Header from "../Header/Header";
import Sidebar from "../Sidebar/Sidebar";
import { useParams } from "react-router-dom";
import axios from "axios";
import { Chart } from "react-google-charts";
import BackGroundImg from "../../assets/bg.png";
import PlayerImg from "../../assets/playerImg.png";

const defaultLogo = () => import("../../assets/mainLogo.gif");

const BASE_URL = import.meta.env.VITE_API_URL || "https://ludorx3.digilateral.com";

const TeamWise = () => {
  const pageName = "TeamWise Stats";
  const { id: adminId } = useParams();

  // Consolidated loading states
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isTeamDataLoading, setIsTeamDataLoading] = useState(false);

  // State management
  const [AllTeamNames, setAllTeamNames] = useState([]);
  const [logoMap, setLogoMap] = useState({});
  const [selectedTeamName, setSelectedTeamName] =
    useState("Guwahati Champions");
  const [teamWiseData, setTeamWiseData] = useState({});
  const [teamStatsData, setTeamStatsData] = useState(null); // Store full API response
  const [rankData, setRankData] = useState([]);
  const [finalScore, setFinalScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [fullCenturies, setFullCenturies] = useState(0);
  const [halfCenturies, setHalfCenturies] = useState(0);

  // Team logos mapping
  const teamLogos = {
    "Delhi Fighters": () =>
      import("../../assets/50 & 100 Logo/100x100/DelhiFighters copy.png"),
    SouthThalaivas: () =>
      import("../../assets/50 & 100 Logo/100x100/SouthThalaivas.png"),
    WestWarriors: () =>
      import("../../assets/50 & 100 Logo/100x100/WestWarriors.png"),
    NorthDabangs: () =>
      import("../../assets/50 & 100 Logo/100x100/NorthDabangs.png"),
    EastTigers: () =>
      import("../../assets/50 & 100 Logo/100x100/EastTigers.png"),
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
    default: defaultLogo,
  };

  // Load all team names and logos on initial mount
  useEffect(() => {
    const initializeData = async () => {
      try {
        setIsInitialLoading(true);

        // Fetch all team names from backend
        const token = localStorage.getItem("token");
        const response = await axios.get(`${BASE_URL}/api/admin/getTeamNames`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const teams = response.data.data?.allTeam || [];
        setAllTeamNames(teams);

        // Load logos from public/teamLogo folder
        const resolvedLogos = {};
        for (const teamName of teams) {
          try {
            // Convert team name to filename format (remove spaces, special chars)
            const logoFileName = teamName
              .replace(/\s+/g, "")
              .replace(/[^a-zA-Z0-9]/g, "");
            // Try to load from public/teamLogo folder
            const logoPath = `/teamLogo/${logoFileName}.png`;
            resolvedLogos[teamName] = logoPath;
          } catch (error) {
            console.error(`Failed to load logo for ${teamName}:`, error);
            // Fallback to default logo if available
            if (teamLogos[teamName]) {
              try {
                resolvedLogos[teamName] = (await teamLogos[teamName]()).default;
              } catch (e) {
                console.error(`Fallback logo also failed for ${teamName}:`, e);
              }
            }
          }
        }
        setLogoMap(resolvedLogos);

        // Load initial team data (use first team if available, otherwise default)
        const initialTeam = teams.length > 0 ? teams[0] : selectedTeamName;
        setSelectedTeamName(initialTeam);
        await loadTeamData(initialTeam);
      } catch (error) {
        console.error("Error initializing data:", error);
      } finally {
        setIsInitialLoading(false);
      }
    };

    initializeData();
    window.scrollTo(0, 0);
  }, []);

  // Calculate team stats from rankData (for centuries/half centuries if needed)
  const calculateTeamStats = () => {
    if (!rankData || rankData.length === 0) return;

    const stats = rankData.reduce(
      (acc, item) => {
        const score = parseInt(item.TotalScore) || 0;

        return {
          totalScore: acc.totalScore + score,
          bestScore: Math.max(acc.bestScore, score),
          centuries: acc.centuries + (score >= 100 ? 1 : 0),
          halfCenturies:
            acc.halfCenturies + (score >= 50 && score < 100 ? 1 : 0),
        };
      },
      { totalScore: 0, bestScore: 0, centuries: 0, halfCenturies: 0 }
    );

    // Final score is already set from API, but keep this for centuries calculation
    setBestScore(stats.bestScore);
    setFullCenturies(stats.centuries);
    setHalfCenturies(stats.halfCenturies);
  };

  useEffect(() => {
    calculateTeamStats();
  }, [rankData]);

  // Function to load team-specific data using new unified API
  const loadTeamData = async (teamName) => {
    try {
      setIsTeamDataLoading(true);

      const token = localStorage.getItem("token");
      const encodedTeamName = encodeURIComponent(teamName);

      // Fetch team stats from new unified API
      const response = await axios.get(
        `${BASE_URL}/api/admin/team/${encodedTeamName}/stats?type=all`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        const data = response.data.data;

        // Store full API response
        setTeamStatsData(data);

        // Set team-wise data for backward compatibility
        setTeamWiseData({
          TotalMatchesByTeam: data.summary.gamesPlayed || 0,
          // Keep other fields if needed for backward compatibility
        });

        // Set rank data (players scores) - already formatted by API
        setRankData(data.playersScores || []);

        // Set final score from API summary
        setFinalScore(data.summary.totalPoints || 0);

        console.log("Team Stats Data:", data);
      }
    } catch (error) {
      console.error("Error loading team data:", error);
    } finally {
      setIsTeamDataLoading(false);
    }
  };

  // Handle team selection
  const handleSelectTeamName = async (teamName) => {
    setSelectedTeamName(teamName);
    await loadTeamData(teamName);
  };

  // UPDATED: Chart configuration for Boundaries Split (4s and 6s)
  const chartData = [
    ["Type", "Count"],
    ["Fours", teamWiseData.Fours || 0],
    ["Sixes", teamWiseData.Sixes || 0],
  ];

  const chartOptions = {
    pieHole: 0.8,
    is3D: false,
    colors: ["#8c0050", "#ff8aa0"],
    backgroundColor: "transparent",
    chartArea: { width: "90%", height: "90%" },
    legend: {
      position: "top",
      alignment: "center",
      textStyle: { color: "#233238", fontSize: 14 },
    },
    pieSliceText: "none",
  };

  // Loading Screen Component
  if (isInitialLoading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-gradient-to-br from-blue-50 to-blue-100 z-50">
        <div className="text-center">
          <div className="relative">
            <div className="w-24 h-24 border-8 border-blue-200 border-t-blue-500 rounded-full animate-spin mx-auto"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-16 h-16 border-8 border-blue-100 border-b-blue-400 rounded-full animate-spin"></div>
            </div>
          </div>
          <h2 className="mt-8 text-2xl font-bold text-blue-600 animate-pulse">
            Hang on Tight!
          </h2>
          <p className="mt-2 text-gray-600">
            We're getting the data ready for you...
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <div
              className="w-3 h-3 bg-blue-500 rounded-full animate-bounce"
              style={{ animationDelay: "0ms" }}
            ></div>
            <div
              className="w-3 h-3 bg-blue-500 rounded-full animate-bounce"
              style={{ animationDelay: "150ms" }}
            ></div>
            <div
              className="w-3 h-3 bg-blue-500 rounded-full animate-bounce"
              style={{ animationDelay: "300ms" }}
            ></div>
          </div>
        </div>
      </div>
    );
  }
  console.log("for best scoreeewe", teamWiseData);
  return (
    <div className="grid grid-cols-2 absolute max-h-[110vh]">
      <Sidebar />

      <div
        className="sm:w-[82vw] w-[92vw] z-1 bg-white absolute sm:left-[230px] left-[10px] sm:overflow-hidden"
        style={{ borderRadius: "80px" }}
      >
        <div className="h-[100px] mb-[-40px]">
          <Header pageName={pageName} />
        </div>

        <div className="sm:mt-[0px] mt-[40px] w-full h-auto">
          <div
            style={{
              backgroundImage: `url(${BackGroundImg})`,
              backgroundBlendMode: "overlay",
            }}
            className="bg-cover bg-no-repeat mx-auto max-w-screen sm:w-[80vw] relative sm:left-[10px]"
          >
            <div className="overflow-y-auto max-h-[150vh] w-full shadow-md overflow-hidden">
              <div className="overflow-x-auto h-[100vh]">
                {/* Team Logos Selection */}
                <div className="flex justify-evenly bg-indigo-300 py-2">
                  {AllTeamNames.map((teamName) => (
                    <div
                      key={teamName}
                      className={`flex flex-col items-center justify-center m-1 transition-all duration-300 ${
                        selectedTeamName === teamName
                          ? "opacity-100 scale-110"
                          : "opacity-30 hover:opacity-60"
                      }`}
                    >
                      {logoMap[teamName] && (
                        <img
                          src={
                            typeof logoMap[teamName] === "string"
                              ? logoMap[teamName]
                              : logoMap[teamName]?.default || logoMap[teamName]
                          }
                          alt={teamName}
                          className="h-[65px] w-[75px] cursor-pointer transition-transform hover:scale-110"
                          onClick={() => handleSelectTeamName(teamName)}
                          onError={(e) => {
                            // Fallback if image fails to load
                            console.error(
                              `Failed to load logo for ${teamName}`
                            );
                            e.target.style.display = "none";
                          }}
                        />
                      )}
                    </div>
                  ))}
                </div>

                {/* Loading Overlay for Team Data */}
                {isTeamDataLoading && (
                  <div className="absolute inset-0 bg-white bg-opacity-75 flex items-center justify-center z-10">
                    <div className="text-center">
                      <div className="w-16 h-16 border-4 border-pink-200 border-t-pink-500 rounded-full animate-spin mx-auto"></div>
                      <p className="mt-4 text-pink-600 font-semibold">
                        Loading team data...
                      </p>
                    </div>
                  </div>
                )}

                {/* Main Content - Restructured Layout */}
                {/* First Row: Games Played (wider), Total Score, Highest Moves, Lowest Moves */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-1">
                  {/* Games Played - Wider */}
                  <div className="p-3 border-indigo-800 border-2 shadow-md text-center h-full flex flex-col justify-between sm:col-span-2">
                    <h1 className="sm:text-[15px] text-sm font-bold text-gray-500 mb-2">
                      Games Played
                    </h1>
                    <p className="text-[18px] font-custom font-bold text-indigo-800 mb-3">
                      {teamWiseData.TotalMatchesByTeam || 0}
                    </p>
                    {/* Position Breakdown */}
                    {teamStatsData?.positionCounts && (
                      <div className="mt-2 pt-2 border-t border-indigo-300">
                        <div className="grid grid-cols-4 gap-1 text-xs">
                          <div className="flex flex-col items-center">
                            <span className="text-gray-600 font-semibold">Position 1</span>
                            <span className="text-indigo-800 font-bold">
                              {teamStatsData.positionCounts.position1 || 0}
                            </span>
                          </div>
                          <div className="flex flex-col items-center">
                            <span className="text-gray-600 font-semibold">Position 2</span>
                            <span className="text-indigo-800 font-bold">
                              {teamStatsData.positionCounts.position2 || 0}
                            </span>
                          </div>
                          <div className="flex flex-col items-center">
                            <span className="text-gray-600 font-semibold">Position 3</span>
                            <span className="text-indigo-800 font-bold">
                              {teamStatsData.positionCounts.position3 || 0}
                            </span>
                          </div>
                          <div className="flex flex-col items-center">
                            <span className="text-gray-600 font-semibold">Position 4</span>
                            <span className="text-indigo-800 font-bold">
                              {teamStatsData.positionCounts.position4 || 0}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Total Score */}
                  <div className="p-3 border-indigo-800 border-2 shadow-md text-center h-full flex flex-col justify-center">
                    <h1 className="sm:text-[15px] text-sm font-bold text-gray-500">
                      Total Score
                    </h1>
                    <p className="text-[18px] font-custom font-bold text-indigo-800">
                      {finalScore || 0}
                    </p>
                  </div>

                  {/* Highest Moves */}
                  <div className="p-3 border-indigo-800 border-2 shadow-md text-center h-full flex flex-col justify-center">
                    <h1 className="sm:text-[15px] text-sm font-bold text-gray-500">
                      Highest Moves
                    </h1>
                    <p className="text-[18px] font-custom font-bold text-indigo-800">
                      {teamStatsData?.highestMoves || 0}
                    </p>
                  </div>

                  {/* Lowest Moves */}
                  <div className="p-3 border-indigo-800 border-2 shadow-md text-center h-full flex flex-col justify-center">
                    <h1 className="sm:text-[15px] text-sm font-bold text-gray-500">
                      Lowest Moves
                    </h1>
                    <p className="text-[18px] font-custom font-bold text-indigo-800">
                      {teamStatsData?.lowestMoves || 0}
                    </p>
                  </div>
                </div>

                {/* Second Row: Top Scorer (left) and Player Scores Table (right) */}
                <div className="sm:flex gap-1 mt-1">
                  {/* Top Scorer - Left */}
                  <div className="w-full sm:w-[50%] p-3 border-indigo-800 border-2 shadow-md text-center h-[150px]">
                    <div className="flex items-center justify-evenly w-full h-full">
                      <div className="flex flex-col items-center text-center">
                        <h1 className="sm:text-[15px] mb-2 text-sm font-bold text-gray-500">
                          Top Scorer
                        </h1>
                        {rankData?.length > 0 && rankData[0]?.TotalScore > 0 ? (
                          <div>
                            <h1 className="sm:text-[18px] text-sm font-custom font-bold text-indigo-800">
                              {rankData[0]?.USERNAME || "N/A"}
                            </h1>
                            <p className="text-[18px] font-custom font-bold text-indigo-800">
                              {rankData[0]?.TotalScore || 0}
                            </p>
                          </div>
                        ) : (
                          <div>
                            <h1 className="sm:text-[18px] text-sm font-custom font-bold text-indigo-800">
                              N/A
                            </h1>
                            <p className="text-[18px] font-custom font-bold text-indigo-800">
                              0
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Player Scores Table - Right */}
                  <div className="w-full sm:w-[50%] p-3 mt-1 border-indigo-800 border-2 shadow-md mx-auto text-center h-[300px]">
                    <h1 className="sm:text-[15px] text-sm font-bold text-gray-500 mb-3">
                      Players Scores Table
                    </h1>
                    <div className="flex justify-center items-center">
                      <div className="sm:overflow-y-auto sm:overflow-x-hidden h-[290px]">
                        <table
                          className="w-full leading-normal"
                          id="doctorTable"
                        >
                          <thead className="sticky top-0 bg-white z-10">
                            <tr>
                              <th className="px-10 py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase">
                                Rk
                              </th>
                              <th className="px-20 py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase">
                                Name
                              </th>
                              {/* <th className="px-10 py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase">
                                AVG
                              </th> */}
                              <th className="px-10 py-2 border-2 text-center font-custom text-xs font-semibold text-gray-600 uppercase">
                                SCORE
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {[...rankData]
                              .sort(
                                (a, b) =>
                                  (parseInt(b.TotalScore) || 0) -
                                  (parseInt(a.TotalScore) || 0)
                              )
                              .map((item, index) => (
                                <tr
                                  key={index}
                                  className="border bg-indigo-200 even:bg-indigo-100"
                                >
                                  <td className="px-18 py-1 text-center font-custom text-sm text-black">
                                    {index + 1}
                                  </td>
                                  <td className="px-18 py-1 text-center font-custom text-sm text-black">
                                    {item.USERNAME}
                                  </td>
                                  {/* <td className="px-18 py-1 text-center font-custom text-sm text-black">
                                    {item.AVG ? item.AVG.toFixed(2) : '0.00'}
                                  </td> */}

                                  <td className="px-18 py-1 text-center font-custom text-sm text-black">
                                    {item.TotalScore}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  {/* Best Score Player */}
                  {/* <div className="w-full p-3 border-pink-500 border-2 sm:w-62 mx-auto shadow-md text-center">
                    <div className="flex items-center justify-evenly w-full">
                      
                      <div className="flex flex-col items-center text-center">
                        <h1 className="sm:text-[15px] mb-4 text-sm font-bold text-gray-500">
                          Best Score
                        </h1>
                        {teamStatsData?.bestScorer ? (
                          <div>
                            <h1 className="sm:text-[18px] text-sm font-custom font-bold text-pink-500">
                              {teamStatsData.bestScorer.mrName || 'N/A'}
                            </h1>
                            <p className="text-[18px] font-custom font-bold text-pink-500">
                              {teamStatsData.bestScorer.totalPoints || 0}
                            </p>
                          </div>
                        ) : (
                          <div>
                            <h1 className="sm:text-[18px] text-sm font-custom font-bold text-pink-500">
                              N/A
                            </h1>
                            <p className="text-[18px] font-custom font-bold text-pink-500">
                              0
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div> */}

                  {/* Best Average */}
                  {/* <div className="w-full p-3 h-[144px] border-pink-500 border-2 sm:w-62 mx-auto shadow-md text-center">
                    <div className="flex items-center justify-evenly w-full">
                      <div className="flex items-center">
                        <img
                          src={PlayerImg}
                          alt="player"
                          width="100px"
                          height="100px"
                        />
                      </div>
                      <div className="flex flex-col items-center text-center">
                        <h1 className="sm:text-[15px] mb-4 text-sm font-bold text-gray-500">
                          Best Average
                        </h1>
                        {teamStatsData?.bestAverage ? (
                          <div>
                            <h1 className="sm:text-[18px] text-sm font-custom font-bold text-pink-500">
                              {teamStatsData.bestAverage.mrName || 'N/A'}
                            </h1>
                            <p className="text-[18px] font-custom font-bold text-pink-500">
                              {teamStatsData.bestAverage.avgPoints?.toFixed(2) || '0.00'}
                            </p>
                          </div>
                        ) : (
                          <div>
                            <h1 className="sm:text-[18px] text-sm font-custom font-bold text-pink-500">
                              N/A
                            </h1>
                            <p className="text-[18px] font-custom font-bold text-pink-500">
                              0.00
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div> */}

                  {/* UPDATED: Centuries and Half Centuries (replaced 4s and 6s) */}
                  {/* <div className="w-full p-3 h-[144px] border-pink-500 border-2 sm:w-100 mx-auto shadow-md text-center flex">
                    <div className="w-1/2 flex flex-col justify-center items-center border-r-2 border-pink-500">
                      <h1 className="sm:text-[15px] text-sm font-bold text-gray-500">
                        Half Centuries <br/> (No. Players)
                      </h1>
                      <p className="text-[20px] font-custom font-bold text-pink-500 mt-2">
                        {halfCenturies || 0}
                      </p>
                    </div>
                    <div className="w-1/2 flex flex-col justify-center items-center">
                      <h1 className="sm:text-[15px] text-sm font-bold text-gray-500">
                        Centuries <br/> (No. Players)
                      </h1>
                      <p className="text-[20px] font-custom font-bold text-pink-500 mt-2">
                        {fullCenturies || 0}
                      </p>
                    </div>
                  </div> */}
                </div>

               
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TeamWise;
