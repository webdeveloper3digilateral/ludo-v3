// import React, { useEffect, useState } from "react";
// import { RotatingLines } from "react-loader-spinner";
// import Sidebar from "../Sidebar/Sidebar";
// import Header from "../Header/Header";
// import toast, { Toaster } from "react-hot-toast";
// import axios from "axios";
// import * as XLSX from "xlsx";
// import { saveAs } from "file-saver";
// import BackGroundImg from "../../assets/bg.png";
// import { FaSyncAlt } from "react-icons/fa";

// const BASE_URL = import.meta.env.VITE_API_URL || "https://ludorx3.digilateral.com";

// const MatchSummary = () => {
//   const pageName = "Game Summary";
//   const [loading, setLoading] = useState(false);

//   const [fromDate, setFromDate] = useState("");
//   const [toDate, setToDate] = useState("");
//   const [dateFrom, setDateFrom] = useState("");
//   const [dateTo, setDateTo] = useState("");

//   const [uploadData, setUploadData] = useState([]);
//   const [games, setGames] = useState([]);

//   const [usernameOptions, setUsernameOptions] = useState([]);
//   const [selectedUsername, setSelectedUsername] = useState("");
//   const [hqOptions, setHqOptions] = useState([]);
//   const [selectedHQ, setSelectedHQ] = useState("");
//   const [selectedChallenger, setSelectedChallenger] = useState("");
//   const [selectChallengerOption, setSelectChallengerOption] = useState([]);
//   const [zoneOptions, setZONEOptions] = useState([]);
//   const [selectedZONE, setSelectedZONE] = useState("");
//   const [regionOptions, setRegionOptions] = useState([]);
//   const [selectedRegion, setSelectedRegion] = useState("");
//   const [teamNameOptions, setTeamNameOptions] = useState([]);
//   const [selectedTeamName, setSelectedTeamName] = useState("");
//   const [specialityOptions, setSpecialityOptions] = useState([]);
//   const [selectedSpeciality, setSelectedSpeciality] = useState("");
//   const [brandNameOptions, setBrandNameOptions] = useState([]);
//   const [selectedBrandName, setSelectedBrandName] = useState("");
//   const [pointsOptions, setPointsOptions] = useState([]);
//   const [selectedPoints, setSelectedPoints] = useState("");
//   const [selectedPreviousTeam, setSelectedPrevTeam] = useState("");
//   const [selectPreviousTeam, setSelectPreviousTeam] = useState([]);

//   const [selectedOpponentTeam, setSelectedOppTeam] = useState("");
//   const [selectOpponentTeam, setSelectOpponentTeam] = useState([]);

//   const Id = localStorage.getItem("UserId");
//   const user = JSON.parse(localStorage.getItem("user") || "{}");

//   const [searchQuery, setSearchQuery] = useState("");

//   const handleSearchChange = (e) => {
//     setSearchQuery(e.target.value);
//   };

//   const [showMoreColumns, setShowMoreColumns] = useState(false);

//   const handleToggleColumns = (index) => {
//     setShowMoreColumns((prevIndex) => (prevIndex === index ? null : index));
//   };

//   const parseDate = (dateStr) => {
//     if (!dateStr) return null;
//     const [day, month, year] = dateStr.split("-").map(Number);
//     const date = new Date(year, month - 1, day);
//     date.setHours(0, 0, 0, 0); // Normalize the date to midnight
//     return date;
//   };

//   const handleFromDateChange = (e) => {
//     setFromDate(e.target.value);
//     setDateFrom(e.target.value);
//   };
//   const handleToDateChange = (e) => {
//     setToDate(e.target.value);
//     setDateTo(e.target.value);
//   };

//   const filteredData = games.length > 0 ? games : uploadData;

//   const removeFilter = () => {
//     setFromDate("");
//     setToDate("");
//     setDateFrom("");
//     setDateTo("");
//   };

//   const formatDate = (iso) => {
//     if (!iso) return "-";
//     const d = new Date(iso);
//     const day = String(d.getDate()).padStart(2, "0");
//     const month = String(d.getMonth() + 1).padStart(2, "0");
//     const year = d.getFullYear();
//     return `${day}-${month}-${year}`;
//   };

//   const formatTeamName = (name) =>
//     name ? name.replace(/([a-z])([A-Z])/g, "$1 $2") : "-";

//   const fetchGames = async () => {
//     try {
//       setLoading(true);
//       const token = localStorage.getItem("token");

//       const params = new URLSearchParams({
//         adminId: user.id || user.adminId || Id || "",
//       });

//       if (dateFrom) params.append("dateFrom", dateFrom);
//       if (dateTo) params.append("dateTo", dateTo);

//       const response = await axios.get(
//         `${BASE_URL}/api/admin/allGames?${params}`,
//         {
//           headers: {
//             Authorization: `Bearer ${token}`,
//           },
//         }
//       );

//       if (response.data.success) {
//         const allGames = response.data.data.allGames || [];

//         // Sort by startTime descending (newest first)
//         const sortedGames = [...allGames].sort((a, b) => {
//           const dateA = a.startTime ? new Date(a.startTime).getTime() : 0;
//           const dateB = b.startTime ? new Date(b.startTime).getTime() : 0;
//           // Fallback to startDate if startTime is not available
//           const fallbackDateA = a.startDate
//             ? new Date(a.startDate.split("-").reverse().join("-")).getTime()
//             : 0;
//           const fallbackDateB = b.startDate
//             ? new Date(b.startDate.split("-").reverse().join("-")).getTime()
//             : 0;

//           const finalDateA = dateA || fallbackDateA;
//           const finalDateB = dateB || fallbackDateB;

//           return finalDateA - finalDateB; // Descending order (newest first)
//         });

//         setGames(sortedGames);
//         setUploadData(sortedGames);
//       }
//     } catch (error) {
//       console.error("Error fetching games:", error);
//       toast.error("Failed to fetch games data");
//     } finally {
//       setLoading(false);
//     }
//   };

//   useEffect(() => {
//     fetchGames();
//   }, [dateFrom, dateTo]);

//   useEffect(() => {
//     window.scrollTo(0, 0);
//   }, []);

//   const exportToExcel = () => {
//     const data = filteredData.map((g, index) => ({
//       "SR.NO": index + 1,
//       "BOARD ID": g.id || "-",
//       STATUS: g.status || "-",
//       "START DATE": g.startTime ? formatDate(g.startTime) : g.startDate || "-",
//       "END DATE": g.endTime ? formatDate(g.endTime) : g.endDate || "-",
//       "TEAM 1": g.player1TeamName
//         ? formatTeamName(g.player1TeamName)
//         : g.teamA || "-",
//       "TEAM 2": g.player2TeamName
//         ? formatTeamName(g.player2TeamName)
//         : g.teamB || "-",
//       "TEAM 3": g.player3TeamName ? formatTeamName(g.player3TeamName) : "-",
//       "TEAM 4": g.player4TeamName ? formatTeamName(g.player4TeamName) : "-",
//       "WINNER 1": g.winner1 || "-",
//       "WINNER 2": g.winner2 || "-",
//       "WINNER 3": g.winner3 || "-",
//       "WINNER 4": g.loser || "-",
//       // "LOSER": g.loser || "-",
//       CREATOR:
//         g.creator || (g.isTournament === true ? "Admin" : g.creatorRole) || "-",
//       "CREATION MODE":
//         g.creationMode ||
//         (g.isTournament === true ? "Tournament" : "ODI") ||
//         "-",
//     }));
//     const workbook = XLSX.utils.book_new();
//     const worksheet = XLSX.utils.json_to_sheet(data);
//     XLSX.utils.book_append_sheet(workbook, worksheet, "MatchData");
//     XLSX.writeFile(workbook, "MatchReport.xlsx");
//   };

//   return (
//     <>
//       <div className="grid grid-cols-2 absolute max-h-[120vh]">
//         <Sidebar />

//         <div
//           className="sm:w-[85vw] w-[92vw] z-1 bg-white  absolute sm:left-[230px] left-[10px] h-[100vh] sm:overflow-hidden"
//           style={{ borderRadius: "80px" }}
//         >
//           <div className="h-[100px] mb-[-20px]">
//             <Header pageName={pageName} />
//           </div>

//           <div className="w-full h-auto ">
//             <div
//               style={{
//                 backgroundImage: `url(${BackGroundImg})`,
//                 backgroundBlendMode: "overlay",
//               }}
//               className="border-indigo-500 border-2 bg-cover bg-no-repeat mx-auto max-w-screen sm:w-[80vw] h-[90vh] relative sm:left-[10px] sm:bottom-5"
//             >
//               <div className="overflow-y-auto max-h-screen sm:w-full w-full rounded-2xl shadow-md">
//                 <div className="overflow-x-auto">
//                   {loading ? (
//                     <h1 className="text-center text-7xl m-32">
//                       <div
//                         role="status"
//                         className="flex justify-center align-center"
//                       >
//                         {/* <h1>Loading...</h1> */}
//                         <RotatingLines
//                           visible={true}
//                           height="56"
//                           width="56"
//                           strokeColor="grey"
//                           strokeWidth="5"
//                           animationDuration="0.75"
//                           ariaLabel="rotating-lines-loading"
//                           wrapperStyle={{}}
//                           wrapperClass=""
//                         />
//                       </div>
//                     </h1>
//                   ) : (
//                     <div className="overflow-hidden">
//                       <div className="flex flex-col sm:flex-row justify-center sm:justify-end items-center gap-2">
//                         <div className="flex justify-center items-center gap-2">
//                           {/* <input
//                             type="text"
//                             value={searchQuery}
//                             onChange={handleSearchChange}
//                             placeholder="Search Doctor Name, CustomerCode & TeamName"
//                             className="sm:ml-5 px-4 py-2 w-[240px] sm:w-[420px] border-2 border-gray-500 text-sm sm:text-base"
//                           /> */}
//                           {/* <div className="mr-4 sm:mt-0" title="Clear Filter">
//                             <svg
//                               xmlns="http://www.w3.org/2000/svg"
//                               viewBox="0 0 16 16"
//                               fill="currentColor"
//                               className="bi bi-arrow-clockwise w-6 sm:w-8 h-6 sm:h-8"
//                               style={{ color: "gray", cursor: "pointer" }}
//                               onClick={removeFilter}
//                             >
//                               <path
//                                 fillRule="evenodd"
//                                 d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2z"
//                               />
//                               <path
//                                 fillRule="evenodd"
//                                 d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966a.25.25 0 0 1 0 .384l-2.36 1.966a.25.25 0 0 1-.41-.192z"
//                               />
//                             </svg>
//                           </div> */}
//                         </div>
//                         <div className="flex justify-center items-center">
//                           <div className="flex justify-center items-center sm:ml-16 ">
//                             <label
//                               htmlFor="from-date"
//                               className="block mt-2 text-xs sm:text-base font-bold text-center"
//                             >
//                               From
//                             </label>
//                             <input
//                               type="date"
//                               id="from-date"
//                               value={fromDate}
//                               onChange={handleFromDateChange}
//                               className="mt-1 sm:h-[5vh] block w-[20vw] sm:w-[10vw] px-2 py-1 text-xs border-2 border-gray-300 focus:outline-none focus:ring-gray-300 focus:border-gray-300 sm:text-sm rounded-md cursor-pointer"
//                             />
//                           </div>
//                           <div className="flex justify-center items-center ml-2">
//                             <label
//                               htmlFor="to-date"
//                               className="mt-2 block text-xs sm:text-base font-bold text-center"
//                             >
//                               To
//                             </label>
//                             <input
//                               type="date"
//                               id="to-date"
//                               value={toDate}
//                               onChange={handleToDateChange}
//                               className="mt-1 sm:h-[5vh] block w-[20vw] sm:w-[10vw] px-2 py-1 text-xs border-2 border-gray-300 focus:outline-none focus:ring-gray-300 focus:border-gray-300 sm:text-sm rounded-md cursor-pointer"
//                             />
//                             <button
//                               onClick={removeFilter}
//                               className="ml-2 p-2.5 rounded-lg border border-slate-300 hover:bg-slate-50"
//                               title="Clear Filter"
//                             >
//                               <FaSyncAlt className="text-slate-600" />
//                             </button>
//                           </div>
//                           <div className="sm:hidden w-20 visible flex justify-center items-center">
//                             <button
//                               type="button"
//                               onClick={exportToExcel}
//                               className="text-white px-2  focus:ring-4 bg-gradient-to-r from-customGradientButtonStart to-customGradientButtonEnd font-medium rounded-full text-[10px] sm:text-sm py-2 sm:mr-16 sm:py-2 focus:outline-none border-2"
//                             >
//                               Download
//                             </button>
//                           </div>
//                         </div>
//                         <div className="sm:visible hidden sm:flex sm:justify-center sm:items-center mr-4">
//                           <button
//                             type="button"
//                             onClick={exportToExcel}
//                             className="text-white  focus:ring-4 bg-gradient-to-r bg-gradient-to-r from-[#1c3a82] to-[#000078] shadow-sm font-medium rounded-full text-xs sm:text-sm px-3 py-2 m-2 sm:mr-16 sm:px-5 sm:py-2 focus:outline-none border-2"
//                           >
//                             Download Excel
//                           </button>
//                         </div>
//                       </div>
//                       <div className="sm:-mx-8 mt-2 px-2 pl-0 sm:px-8 py-0 overflow-auto">
//                         <div className="sm:h-[80vh] inline-block min-w-full shadow rounded-lg">
//                           <table
//                             className="min-w-full leading-normal hidden sm:block"
//                             id="doctorTable"
//                           >
//                             <thead>
//                               <tr>
//                                 <th className="px-6 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   SR.NO.
//                                 </th>
//                                 <th className="px-6 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   BOARD ID
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
//                                   STATUS
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   START DATE
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   END DATE
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   TEAM 1
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   TEAM 2
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   TEAM 3
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   TEAM 4
//                                 </th>

//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   WINNER 1
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   WINNER 2
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   WINNER 3
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   WINNER 4
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
//                                   CREATOR
//                                 </th>
//                                 <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
//                                   CREATION MODE
//                                 </th>
//                               </tr>
//                             </thead>
//                             <tbody>
//                               {filteredData.map((g, index) => (
//                                 <tr
//                                   key={g.id || index}
//                                   className="border bg-indigo-200 even:bg-indigo-100"
//                                 >
//                                   <td className="px-18 py-1 text-center text-sm text-black">
//                                     {index + 1}
//                                   </td>
//                                   <td className="px-18 py-1 text-center text-sm text-black">
//                                     {g.id || index + 1}
//                                   </td>
//                                   <td className="px-18 py-1 text-center text-sm text-black capitalize whitespace-nowrap">
//                                     {g.status || "-"}
//                                   </td>
//                                   <td className="px-18 py-1 text-center text-sm text-black whitespace-nowrap">
//                                     {g.startTime
//                                       ? formatDate(g.startTime)
//                                       : g.startDate || "-"}
//                                   </td>
//                                   <td className="px-18 py-1 text-center text-sm text-black whitespace-nowrap">
//                                     {g.endTime
//                                       ? formatDate(g.endTime)
//                                       : g.endDate || "-"}
//                                   </td>
//                                   <td className="px-10 py-1 text-center text-sm text-black whitespace-nowrap">
//                                     {g.player1TeamName
//                                       ? formatTeamName(g.player1TeamName)
//                                       : g.teamA || "-"}
//                                   </td>
//                                   <td className="px-10 py-1 text-center text-sm text-black whitespace-nowrap">
//                                     {g.player2TeamName
//                                       ? formatTeamName(g.player2TeamName)
//                                       : g.teamB || "-"}
//                                   </td>
//                                   <td className="px-10 py-1 text-center text-sm text-black whitespace-nowrap">
//                                     {g.player3TeamName
//                                       ? formatTeamName(g.player3TeamName)
//                                       : "-"}
//                                   </td>
//                                   <td className="px-10 py-1 text-center text-sm text-black whitespace-nowrap">
//                                     {g.player4TeamName
//                                       ? formatTeamName(g.player4TeamName)
//                                       : "-"}
//                                   </td>

//                                   <td className="px-10 py-1 text-center text-sm text-black">
//                                     {g.winner1TeamName || "-"}
//                                   </td>
//                                   <td className="px-10 py-1 text-center text-sm text-black">
//                                     {g.winner2TeamName || "-"}
//                                   </td>
//                                   <td className="px-10 py-1 text-center text-sm text-black">
//                                     {g.winner3TeamName || "-"}
//                                   </td>
//                                   <td className="px-10 py-1 text-center text-sm text-black">
//                                     {g.winner4TeamName || "-"}
//                                   </td>
//                                   <td className="px-10 py-1 text-center text-sm text-black">
//                                     {g.creator ||
//                                       (g.isTournament === true
//                                         ? "Admin"
//                                         : g.creatorRole) ||
//                                       "-"}
//                                   </td>
//                                   <td className="px-10 py-1 text-center text-sm text-black">
//                                     {g.creationMode ||
//                                       (g.isTournament === true
//                                         ? "Tournament"
//                                         : "ODI") ||
//                                       "-"}
//                                   </td>
//                                 </tr>
//                               ))}
//                             </tbody>
//                           </table>
//                           <table
//                             className="min-w-full leading-normal sm:hidden text-xs"
//                             id="doctorTable"
//                           >
//                             <thead>
//                               <tr>
//                                 <th className="px-1 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider">
//                                   SR.no
//                                 </th>
//                                 <th className="px-3 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider">
//                                   StartDate
//                                 </th>
//                                 <th className="px-2 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider">
//                                   Result
//                                 </th>
//                                 <th className="px-2 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider"></th>
//                               </tr>
//                             </thead>
//                             <tbody>
//                               {filteredData.map((g, index, arr) => (
//                                 <React.Fragment key={g.id || index}>
//                                   <tr className="border bg-indigo-200 even:bg-indigo-100">
//                                     <td className="px-1 py-1  text-left text-sm text-black">
//                                       {arr.length - index}
//                                     </td>
//                                     <td className="px-2 py-1  text-left text-sm text-black">
//                                       {g.startTime
//                                         ? formatDate(g.startTime)
//                                         : g.startDate || "-"}
//                                     </td>
//                                     <td className="px-18 py-1  text-center text-sm text-black">
//                                       {g.winner1 ||
//                                       g.winner2 ||
//                                       g.winner3 ||
//                                       g.loser
//                                         ? `${
//                                             g.winner1
//                                               ? `Winner: ${g.winner1}`
//                                               : ""
//                                           }${
//                                             g.winner2 ? `, ${g.winner2}` : ""
//                                           }${
//                                             g.winner3 ? `, ${g.winner3}` : ""
//                                           }${
//                                             g.loser
//                                               ? ` | Loser: ${g.loser}`
//                                               : ""
//                                           }`
//                                         : "-"}
//                                     </td>
//                                     <td className="lg:hidden border border-white px-1">
//                                       <button
//                                         className="text-indigo-600 lg:hidden"
//                                         onClick={() =>
//                                           handleToggleColumns(index)
//                                         }
//                                       >
//                                         {showMoreColumns === index ? (
//                                           <svg
//                                             xmlns="http://www.w3.org/2000/svg"
//                                             width="16"
//                                             height="16"
//                                             fill="currentColor"
//                                             className="bi bi-dash-circle"
//                                             viewBox="0 0 16 16"
//                                           >
//                                             <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16" />
//                                             <path d="M4 8a.5.5 0 0 1 .5-.5h7a.5.5 0 0 1 0 1h-7A.5.5 0 0 1 4 8" />
//                                           </svg>
//                                         ) : (
//                                           <svg
//                                             xmlns="http://www.w3.org/2000/svg"
//                                             width="16"
//                                             height="16"
//                                             fill="currentColor"
//                                             className="bi bi-plus-circle"
//                                             viewBox="0 0 16 16"
//                                           >
//                                             <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16" />
//                                             <path d="M8 4a.5.5 0 0 1 .5.5v3h3a.5.5 0 0 1 0 1h-3v3a.5.5 0 0 1-1 0v-3H4.5a.5.5 0 0 1 0-1h3v-3A.5.5 0 0 1 8 4" />
//                                           </svg>
//                                         )}
//                                       </button>
//                                     </td>
//                                   </tr>
//                                   {showMoreColumns === index && (
//                                     <tr>
//                                       <td
//                                         colSpan={4}
//                                         className=" px-1 py-2 text-[14px]"
//                                       >
//                                         <div className="flex flex-col gap-2">
//                                           <div>
//                                             <strong>EndDate:</strong>{" "}
//                                             {g.endTime
//                                               ? formatDate(g.endTime)
//                                               : g.endDate || "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Player 1:</strong>{" "}
//                                             {g.player1TeamName
//                                               ? formatTeamName(
//                                                   g.player1TeamName
//                                                 )
//                                               : g.teamA || "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Player 2:</strong>{" "}
//                                             {g.player2TeamName
//                                               ? formatTeamName(
//                                                   g.player2TeamName
//                                                 )
//                                               : g.teamB || "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Player 3:</strong>{" "}
//                                             {g.player3TeamName
//                                               ? formatTeamName(
//                                                   g.player3TeamName
//                                                 )
//                                               : "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Player 4:</strong>{" "}
//                                             {g.player4TeamName
//                                               ? formatTeamName(
//                                                   g.player4TeamName
//                                                 )
//                                               : "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Status:</strong>{" "}
//                                             {g.status || "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Creator:</strong>{" "}
//                                             {g.creator ||
//                                               (g.isTournament === true
//                                                 ? "Admin"
//                                                 : g.creatorRole) ||
//                                               "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Creation Mode:</strong>{" "}
//                                             {g.creationMode ||
//                                               (g.isTournament === true
//                                                 ? "Tournament"
//                                                 : "ODI") ||
//                                               "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Winner 1:</strong>{" "}
//                                             {g.winner1 || "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Winner 2:</strong>{" "}
//                                             {g.winner2 || "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Winner 3:</strong>{" "}
//                                             {g.winner3 || "-"}
//                                           </div>
//                                           <div>
//                                             <strong>Loser:</strong>{" "}
//                                             {g.loser || "-"}
//                                           </div>
//                                         </div>
//                                       </td>
//                                     </tr>
//                                   )}
//                                 </React.Fragment>
//                               ))}
//                             </tbody>
//                           </table>
//                         </div>
//                       </div>
//                     </div>
//                   )}
//                 </div>
//               </div>
//             </div>
//           </div>
//         </div>
//         <Toaster />
//       </div>
//     </>
//   );
// };

// export default MatchSummary;

import React, { useEffect, useState, useMemo } from "react";
import { RotatingLines } from "react-loader-spinner";
import Sidebar from "../Sidebar/Sidebar";
import Header from "../Header/Header";
import toast, { Toaster } from "react-hot-toast";
import axios from "axios";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import BackGroundImg from "../../assets/bg.png";
import { FaSyncAlt } from "react-icons/fa";

const BASE_URL = import.meta.env.VITE_API_URL || "https://ludorx3.digilateral.com";

const MatchSummary = () => {
  const pageName = "Game Summary";
  const [loading, setLoading] = useState(false);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [uploadData, setUploadData] = useState([]);
  const [games, setGames] = useState([]);

  // Filter states
  const [selectedBoardId, setSelectedBoardId] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [selectedStartDate, setSelectedStartDate] = useState("");
  const [selectedEndDate, setSelectedEndDate] = useState("");
  const [selectedTeam1, setSelectedTeam1] = useState("");
  const [selectedTeam2, setSelectedTeam2] = useState("");
  const [selectedTeam3, setSelectedTeam3] = useState("");
  const [selectedTeam4, setSelectedTeam4] = useState("");
  const [selectedWinner1, setSelectedWinner1] = useState("");
  const [selectedWinner2, setSelectedWinner2] = useState("");
  const [selectedWinner3, setSelectedWinner3] = useState("");
  const [selectedWinner4, setSelectedWinner4] = useState("");

  const Id = localStorage.getItem("UserId");
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  const [showMoreColumns, setShowMoreColumns] = useState(false);

  const handleToggleColumns = (index) => {
    setShowMoreColumns((prevIndex) => (prevIndex === index ? null : index));
  };

  const handleFromDateChange = (e) => {
    setFromDate(e.target.value);
    setDateFrom(e.target.value);
  };

  const handleToDateChange = (e) => {
    setToDate(e.target.value);
    setDateTo(e.target.value);
  };


  const formatDate = (iso) => {
    if (!iso) return "-";
    const d = new Date(iso);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  };

  const formatTeamName = (name) =>
    name ? name.replace(/([a-z])([A-Z])/g, "$1 $2") : "-";
  // Get unique values for filter dropdowns
  const filterOptions = useMemo(() => {
    const dataSource = games.length > 0 ? games : uploadData;
    
    return {
      boardIds: [...new Set(dataSource.map(g => g.id).filter(Boolean))].sort((a, b) => a - b),
      statuses: [...new Set(dataSource.map(g => g.status).filter(Boolean))],
      startDates: [...new Set(dataSource.map(g => g.startTime ? formatDate(g.startTime) : g.startDate).filter(Boolean))],
      endDates: [...new Set(dataSource.map(g => g.endTime ? formatDate(g.endTime) : g.endDate).filter(Boolean))],
      team1s: [...new Set(dataSource.map(g => g.player1TeamName ? formatTeamName(g.player1TeamName) : g.teamA).filter(Boolean))],
      team2s: [...new Set(dataSource.map(g => g.player2TeamName ? formatTeamName(g.player2TeamName) : g.teamB).filter(Boolean))],
      team3s: [...new Set(dataSource.map(g => g.player3TeamName ? formatTeamName(g.player3TeamName) : null).filter(Boolean))],
      team4s: [...new Set(dataSource.map(g => g.player4TeamName ? formatTeamName(g.player4TeamName) : null).filter(Boolean))],
      winner1s: [...new Set(dataSource.map(g => g.winner1TeamName).filter(Boolean))],
      winner2s: [...new Set(dataSource.map(g => g.winner2TeamName).filter(Boolean))],
      winner3s: [...new Set(dataSource.map(g => g.winner3TeamName).filter(Boolean))],
      winner4s: [...new Set(dataSource.map(g => g.winner4TeamName).filter(Boolean))],
    };
  }, [games, uploadData]);

  // Filtered data based on all filter selections
  const filteredData = useMemo(() => {
    const dataSource = games.length > 0 ? games : uploadData;
    
    return dataSource.filter(g => {
      if (selectedBoardId && g.id !== parseInt(selectedBoardId)) return false;
      if (selectedStatus && g.status !== selectedStatus) return false;
      if (selectedStartDate) {
        const startDate = g.startTime ? formatDate(g.startTime) : g.startDate;
        if (startDate !== selectedStartDate) return false;
      }
      if (selectedEndDate) {
        const endDate = g.endTime ? formatDate(g.endTime) : g.endDate;
        if (endDate !== selectedEndDate) return false;
      }
      if (selectedTeam1) {
        const team1 = g.player1TeamName ? formatTeamName(g.player1TeamName) : g.teamA;
        if (team1 !== selectedTeam1) return false;
      }
      if (selectedTeam2) {
        const team2 = g.player2TeamName ? formatTeamName(g.player2TeamName) : g.teamB;
        if (team2 !== selectedTeam2) return false;
      }
      if (selectedTeam3) {
        const team3 = g.player3TeamName ? formatTeamName(g.player3TeamName) : null;
        if (team3 !== selectedTeam3) return false;
      }
      if (selectedTeam4) {
        const team4 = g.player4TeamName ? formatTeamName(g.player4TeamName) : null;
        if (team4 !== selectedTeam4) return false;
      }
      if (selectedWinner1 && g.winner1TeamName !== selectedWinner1) return false;
      if (selectedWinner2 && g.winner2TeamName !== selectedWinner2) return false;
      if (selectedWinner3 && g.winner3TeamName !== selectedWinner3) return false;
      if (selectedWinner4 && g.winner4TeamName !== selectedWinner4) return false;
      
      return true;
    });
  }, [games, uploadData, selectedBoardId, selectedStatus, selectedStartDate, selectedEndDate, 
      selectedTeam1, selectedTeam2, selectedTeam3, selectedTeam4, 
      selectedWinner1, selectedWinner2, selectedWinner3, selectedWinner4]);

  const removeFilter = () => {
    setFromDate("");
    setToDate("");
    setDateFrom("");
    setDateTo("");
    setSelectedBoardId("");
    setSelectedStatus("");
    setSelectedStartDate("");
    setSelectedEndDate("");
    setSelectedTeam1("");
    setSelectedTeam2("");
    setSelectedTeam3("");
    setSelectedTeam4("");
    setSelectedWinner1("");
    setSelectedWinner2("");
    setSelectedWinner3("");
    setSelectedWinner4("");
  };

  

  

  const fetchGames = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");

      const params = new URLSearchParams({
        adminId: user.id || user.adminId || Id || "",
      });

      if (dateFrom) params.append("dateFrom", dateFrom);
      if (dateTo) params.append("dateTo", dateTo);

      const response = await axios.get(
        `${BASE_URL}/api/admin/allGames?${params}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        const allGames = response.data.data.allGames || [];

        const sortedGames = [...allGames].sort((a, b) => {
          const dateA = a.startTime ? new Date(a.startTime).getTime() : 0;
          const dateB = b.startTime ? new Date(b.startTime).getTime() : 0;
          const fallbackDateA = a.startDate
            ? new Date(a.startDate.split("-").reverse().join("-")).getTime()
            : 0;
          const fallbackDateB = b.startDate
            ? new Date(b.startDate.split("-").reverse().join("-")).getTime()
            : 0;

          const finalDateA = dateA || fallbackDateA;
          const finalDateB = dateB || fallbackDateB;

          return finalDateA - finalDateB;
        });

        setGames(sortedGames);
        setUploadData(sortedGames);
      }
    } catch (error) {
      console.error("Error fetching games:", error);
      toast.error("Failed to fetch games data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGames();
  }, [dateFrom, dateTo]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const exportToExcel = () => {
    const data = filteredData.map((g, index) => ({
      "SR.NO": index + 1,
      "BOARD ID": g.id || "-",
      STATUS: g.status || "-",
      "START DATE": g.startTime ? formatDate(g.startTime) : g.startDate || "-",
      "END DATE": g.endTime ? formatDate(g.endTime) : g.endDate || "-",
      "TEAM 1": g.player1TeamName
        ? formatTeamName(g.player1TeamName)
        : g.teamA || "-",
      "TEAM 2": g.player2TeamName
        ? formatTeamName(g.player2TeamName)
        : g.teamB || "-",
      "TEAM 3": g.player3TeamName ? formatTeamName(g.player3TeamName) : "-",
      "TEAM 4": g.player4TeamName ? formatTeamName(g.player4TeamName) : "-",
      "WINNER 1": g.winner1 || "-",
      "WINNER 2": g.winner2 || "-",
      "WINNER 3": g.winner3 || "-",
      "WINNER 4": g.loser || "-",
      CREATOR:
        g.creator || (g.isTournament === true ? "Admin" : g.creatorRole) || "-",
      "CREATION MODE":
        g.creationMode ||
        (g.isTournament === true ? "Tournament" : "ODI") ||
        "-",
    }));
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(workbook, worksheet, "MatchData");
    XLSX.writeFile(workbook, "MatchReport.xlsx");
  };

  return (
    <>
      <div className="grid grid-cols-2 absolute max-h-[120vh]">
        <Sidebar />

        <div
          className="sm:w-[85vw] w-[92vw] z-1 bg-white  absolute sm:left-[230px] left-[10px] h-[100vh] sm:overflow-hidden"
          style={{ borderRadius: "80px" }}
        >
          <div className="h-[100px] mb-[-20px]">
            <Header pageName={pageName} />
          </div>

          <div className="w-full h-auto ">
            <div
              style={{
                backgroundImage: `url(${BackGroundImg})`,
                backgroundBlendMode: "overlay",
              }}
              className="border-indigo-500 border-2 bg-cover bg-no-repeat mx-auto max-w-screen sm:w-[80vw] h-[90vh] relative sm:left-[10px] sm:bottom-5"
            >
              <div className="overflow-y-auto max-h-screen sm:w-full w-full rounded-2xl shadow-md">
                <div className="overflow-x-auto">
                  {loading ? (
                    <h1 className="text-center text-7xl m-32">
                      <div
                        role="status"
                        className="flex justify-center align-center"
                      >
                        <RotatingLines
                          visible={true}
                          height="56"
                          width="56"
                          strokeColor="grey"
                          strokeWidth="5"
                          animationDuration="0.75"
                          ariaLabel="rotating-lines-loading"
                          wrapperStyle={{}}
                          wrapperClass=""
                        />
                      </div>
                    </h1>
                  ) : (
                    <div className="overflow-hidden">
                      <div className="flex flex-col sm:flex-row justify-center sm:justify-end items-center gap-2">
                        <div className="flex justify-center items-center">
                          <div className="flex justify-center items-center sm:ml-16 ">
                            <label
                              htmlFor="from-date"
                              className="block mt-2 text-xs sm:text-base font-bold text-center"
                            >
                              From
                            </label>
                            <input
                              type="date"
                              id="from-date"
                              value={fromDate}
                              onChange={handleFromDateChange}
                              className="mt-1 sm:h-[5vh] block w-[20vw] sm:w-[10vw] px-2 py-1 text-xs border-2 border-gray-300 focus:outline-none focus:ring-gray-300 focus:border-gray-300 sm:text-sm rounded-md cursor-pointer"
                            />
                          </div>
                          <div className="flex justify-center items-center ml-2">
                            <label
                              htmlFor="to-date"
                              className="mt-2 block text-xs sm:text-base font-bold text-center"
                            >
                              To
                            </label>
                            <input
                              type="date"
                              id="to-date"
                              value={toDate}
                              onChange={handleToDateChange}
                              className="mt-1 sm:h-[5vh] block w-[20vw] sm:w-[10vw] px-2 py-1 text-xs border-2 border-gray-300 focus:outline-none focus:ring-gray-300 focus:border-gray-300 sm:text-sm rounded-md cursor-pointer"
                            />
                            <button
                              onClick={removeFilter}
                              className="ml-2 p-2.5 rounded-lg border border-slate-300 hover:bg-slate-50"
                              title="Clear Filter"
                            >
                              <FaSyncAlt className="text-slate-600" />
                            </button>
                          </div>
                          <div className="sm:hidden w-20 visible flex justify-center items-center">
                            <button
                              type="button"
                              onClick={exportToExcel}
                              className="text-white px-2  focus:ring-4 bg-gradient-to-r from-customGradientButtonStart to-customGradientButtonEnd font-medium rounded-full text-[10px] sm:text-sm py-2 sm:mr-16 sm:py-2 focus:outline-none border-2"
                            >
                              Download
                            </button>
                          </div>
                        </div>
                        <div className="sm:visible hidden sm:flex sm:justify-center sm:items-center mr-4">
                          <button
                            type="button"
                            onClick={exportToExcel}
                            className="text-white  focus:ring-4 bg-gradient-to-r bg-gradient-to-r from-[#1c3a82] to-[#000078] shadow-sm font-medium rounded-full text-xs sm:text-sm px-3 py-2 m-2 sm:mr-16 sm:px-5 sm:py-2 focus:outline-none border-2"
                          >
                            Download Excel
                          </button>
                        </div>
                      </div>
                      <div className="sm:-mx-8 mt-2 px-2 pl-0 sm:px-8 py-0 overflow-auto">
                        <div className="sm:h-[80vh] inline-block min-w-full shadow rounded-lg">
                          <table
                            className="min-w-full leading-normal hidden sm:block"
                            id="doctorTable"
                          >
                            <thead>
                              <tr>
                                <th className="px-6 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  SR.NO.
                                </th>
                                <th className="px-6 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>BOARD ID</div>
                                  <select
                                    value={selectedBoardId}
                                    onChange={(e) => setSelectedBoardId(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.boardIds.map((id) => (
                                      <option key={id} value={id}>{id}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  <div>STATUS</div>
                                  <select
                                    value={selectedStatus}
                                    onChange={(e) => setSelectedStatus(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500 capitalize"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.statuses.map((status) => (
                                      <option key={status} value={status}>{status}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>START DATE</div>
                                  <select
                                    value={selectedStartDate}
                                    onChange={(e) => setSelectedStartDate(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.startDates.map((date) => (
                                      <option key={date} value={date}>{date}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>END DATE</div>
                                  <select
                                    value={selectedEndDate}
                                    onChange={(e) => setSelectedEndDate(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.endDates.map((date) => (
                                      <option key={date} value={date}>{date}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>TEAM 1</div>
                                  <select
                                    value={selectedTeam1}
                                    onChange={(e) => setSelectedTeam1(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.team1s.map((team) => (
                                      <option key={team} value={team}>{team}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>TEAM 2</div>
                                  <select
                                    value={selectedTeam2}
                                    onChange={(e) => setSelectedTeam2(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.team2s.map((team) => (
                                      <option key={team} value={team}>{team}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>TEAM 3</div>
                                  <select
                                    value={selectedTeam3}
                                    onChange={(e) => setSelectedTeam3(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.team3s.map((team) => (
                                      <option key={team} value={team}>{team}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>TEAM 4</div>
                                  <select
                                    value={selectedTeam4}
                                    onChange={(e) => setSelectedTeam4(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.team4s.map((team) => (
                                      <option key={team} value={team}>{team}</option>
                                    ))}
                                  </select>
                                </th>

                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>WINNER 1</div>
                                  <select
                                    value={selectedWinner1}
                                    onChange={(e) => setSelectedWinner1(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.winner1s.map((winner) => (
                                      <option key={winner} value={winner}>{winner}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>WINNER 2</div>
                                  <select
                                    value={selectedWinner2}
                                    onChange={(e) => setSelectedWinner2(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.winner2s.map((winner) => (
                                      <option key={winner} value={winner}>{winner}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>WINNER 3</div>
                                  <select
                                    value={selectedWinner3}
                                    onChange={(e) => setSelectedWinner3(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.winner3s.map((winner) => (
                                      <option key={winner} value={winner}>{winner}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <div>WINNER 4</div>
                                  <select
                                    value={selectedWinner4}
                                    onChange={(e) => setSelectedWinner4(e.target.value)}
                                    className="mt-1 w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  >
                                    <option value="">All</option>
                                    {filterOptions.winner4s.map((winner) => (
                                      <option key={winner} value={winner}>{winner}</option>
                                    ))}
                                  </select>
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  CREATOR
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  CREATION MODE
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredData.map((g, index) => (
                                <tr
                                  key={g.id || index}
                                  className="border bg-indigo-200 even:bg-indigo-100"
                                >
                                  <td className="px-18 py-1 text-center text-sm text-black">
                                    {index + 1}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black">
                                    {g.id || index + 1}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black capitalize whitespace-nowrap">
                                    {g.status || "-"}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black whitespace-nowrap">
                                    {g.startTime
                                      ? formatDate(g.startTime)
                                      : g.startDate || "-"}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black whitespace-nowrap">
                                    {g.endTime
                                      ? formatDate(g.endTime)
                                      : g.endDate || "-"}
                                  </td>
                                  <td className="px-10 py-1 text-center text-sm text-black whitespace-nowrap">
                                    {g.player1TeamName
                                      ? formatTeamName(g.player1TeamName)
                                      : g.teamA || "-"}
                                  </td>
                                  <td className="px-10 py-1 text-center text-sm text-black whitespace-nowrap">
                                    {g.player2TeamName
                                      ? formatTeamName(g.player2TeamName)
                                      : g.teamB || "-"}
                                  </td>
                                  <td className="px-10 py-1 text-center text-sm text-black whitespace-nowrap">
                                    {g.player3TeamName
                                      ? formatTeamName(g.player3TeamName)
                                      : "-"}
                                  </td>
                                  <td className="px-10 py-1 text-center text-sm text-black whitespace-nowrap">
                                    {g.player4TeamName
                                      ? formatTeamName(g.player4TeamName)
                                      : "-"}
                                  </td>

                                  <td className="px-10 py-1 text-center text-sm text-black">
                                    {g.winner1TeamName || "-"}
                                  </td>
                                  <td className="px-10 py-1 text-center text-sm text-black">
                                    {g.winner2TeamName || "-"}
                                  </td>
                                  <td className="px-10 py-1 text-center text-sm text-black">
                                    {g.winner3TeamName || "-"}
                                  </td>
                                  <td className="px-10 py-1 text-center text-sm text-black">
                                    {g.winner4TeamName || "-"}
                                  </td>
                                  <td className="px-10 py-1 text-center text-sm text-black">
                                    {g.creator ||
                                      (g.isTournament === true
                                        ? "Admin"
                                        : g.creatorRole) ||
                                      "-"}
                                  </td>
                                  <td className="px-10 py-1 text-center text-sm text-black">
                                    {g.creationMode ||
                                      (g.isTournament === true
                                        ? "Tournament"
                                        : "ODI") ||
                                      "-"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {/* Mobile table remains unchanged */}
                          <table
                            className="min-w-full leading-normal sm:hidden text-xs"
                            id="doctorTable"
                          >
                            <thead>
                              <tr>
                                <th className="px-1 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider">
                                  SR.no
                                </th>
                                <th className="px-3 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider">
                                  StartDate
                                </th>
                                <th className="px-2 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider">
                                  Result
                                </th>
                                <th className="px-2 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider"></th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredData.map((g, index, arr) => (
                                <React.Fragment key={g.id || index}>
                                  <tr className="border bg-indigo-200 even:bg-indigo-100">
                                    <td className="px-1 py-1  text-left text-sm text-black">
                                      {arr.length - index}
                                    </td>
                                    <td className="px-2 py-1  text-left text-sm text-black">
                                      {g.startTime
                                        ? formatDate(g.startTime)
                                        : g.startDate || "-"}
                                    </td>
                                    <td className="px-18 py-1  text-center text-sm text-black">
                                      {g.winner1 ||
                                      g.winner2 ||
                                      g.winner3 ||
                                      g.loser
                                        ? `${
                                            g.winner1
                                              ? `Winner: ${g.winner1}`
                                              : ""
                                          }${
                                            g.winner2 ? `, ${g.winner2}` : ""
                                          }${
                                            g.winner3 ? `, ${g.winner3}` : ""
                                          }${
                                            g.loser
                                              ? ` | Loser: ${g.loser}`
                                              : ""
                                          }`
                                        : "-"}
                                    </td>
                                    <td className="lg:hidden border border-white px-1">
                                      <button
                                        className="text-indigo-600 lg:hidden"
                                        onClick={() =>
                                          handleToggleColumns(index)
                                        }
                                      >
                                        {showMoreColumns === index ? (
                                          <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            width="16"
                                            height="16"
                                            fill="currentColor"
                                            className="bi bi-dash-circle"
                                            viewBox="0 0 16 16"
                                          >
                                            <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16" />
                                            <path d="M4 8a.5.5 0 0 1 .5-.5h7a.5.5 0 0 1 0 1h-7A.5.5 0 0 1 4 8" />
                                          </svg>
                                        ) : (
                                          <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            width="16"
                                            height="16"
                                            fill="currentColor"
                                            className="bi bi-plus-circle"
                                            viewBox="0 0 16 16"
                                          >
                                            <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16" />
                                            <path d="M8 4a.5.5 0 0 1 .5.5v3h3a.5.5 0 0 1 0 1h-3v3a.5.5 0 0 1-1 0v-3H4.5a.5.5 0 0 1 0-1h3v-3A.5.5 0 0 1 8 4" />
                                          </svg>
                                        )}
                                      </button>
                                    </td>
                                  </tr>
                                  {showMoreColumns === index && (
                                    <tr>
                                      <td
                                        colSpan={4}
                                        className=" px-1 py-2 text-[14px]"
                                      >
                                        <div className="flex flex-col gap-2">
                                          <div>
                                            <strong>EndDate:</strong>{" "}
                                            {g.endTime
                                              ? formatDate(g.endTime)
                                              : g.endDate || "-"}
                                          </div>
                                          <div>
                                            <strong>Player 1:</strong>{" "}
                                            {g.player1TeamName
                                              ? formatTeamName(
                                                  g.player1TeamName
                                                )
                                              : g.teamA || "-"}
                                          </div>
                                          <div>
                                            <strong>Player 2:</strong>{" "}
                                            {g.player2TeamName
                                              ? formatTeamName(
                                                  g.player2TeamName
                                                )
                                              : g.teamB || "-"}
                                          </div>
                                          <div>
                                            <strong>Player 3:</strong>{" "}
                                            {g.player3TeamName
                                              ? formatTeamName(
                                                  g.player3TeamName
                                                )
                                              : "-"}
                                          </div>
                                          <div>
                                            <strong>Player 4:</strong>{" "}
                                            {g.player4TeamName
                                              ? formatTeamName(
                                                  g.player4TeamName
                                                )
                                              : "-"}
                                          </div>
                                          <div>
                                            <strong>Status:</strong>{" "}
                                            {g.status || "-"}
                                          </div>
                                          <div>
                                            <strong>Creator:</strong>{" "}
                                            {g.creator ||
                                              (g.isTournament === true
                                                ? "Admin"
                                                : g.creatorRole) ||
                                              "-"}
                                          </div>
                                          <div>
                                            <strong>Creation Mode:</strong>{" "}
                                            {g.creationMode ||
                                              (g.isTournament === true
                                                ? "Tournament"
                                                : "ODI") ||
                                              "-"}
                                          </div>
                                          <div>
                                            <strong>Winner 1:</strong>{" "}
                                            {g.winner1 || "-"}
                                          </div>
                                          <div>
                                            <strong>Winner 2:</strong>{" "}
                                            {g.winner2 || "-"}
                                          </div>
                                          <div>
                                            <strong>Winner 3:</strong>{" "}
                                            {g.winner3 || "-"}
                                          </div>
                                          <div>
                                            <strong>Loser:</strong>{" "}
                                            {g.loser || "-"}
                                          </div>
                                        </div>
                                      </td>
                                    </tr>
                                  )}
                                </React.Fragment>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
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

export default MatchSummary;
