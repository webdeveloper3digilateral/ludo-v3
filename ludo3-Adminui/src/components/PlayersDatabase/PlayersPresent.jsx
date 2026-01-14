import React, { useEffect, useState, Fragment } from "react";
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

const PlayersPresent = () => {
  const pageName = "All Players";
  const [loading, setLoading] = useState(false);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [uploadData, setUploadData] = useState([]);
  const [players, setPlayers] = useState([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [showModal, setShowModal] = useState(false);

  // Filters
  const [filterId, setFilterId] = useState("");
  const [filterName, setFilterName] = useState("");
  const [filterRole, setFilterRole] = useState("");
  const [filterHq, setFilterHq] = useState("");
  const [filterRegion, setFilterRegion] = useState("");
  const [filterZone, setFilterZone] = useState("");
  const [filterTeamName, setFilterTeamName] = useState("");

  const user = JSON.parse(localStorage.getItem("user") || "{}");

  const [editData, setEditData] = useState({});

  const [userDetails, setUserDetails] = useState({
    userId: "",
    userName: "",
    HQ: "",
    Zone: "",
    Region: "",
    TeamName: "",
  });

  const BusinessUnit = localStorage.getItem("BusinessUnit");

  // ✅ Check if business unit is DIGI to show/hide columns
  const isDIGI = BusinessUnit === "DIGI";

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
  };

  const [showMoreColumns, setShowMoreColumns] = useState(false);

  const handleToggleColumns = (index) => {
    setShowMoreColumns((prevIndex) => (prevIndex === index ? null : index));
  };

  const ThFilter = ({ label, value, onChange, options }) => (
    <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
      <div>{label}</div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full border px-2 py-1 rounded text-xs bg-white"
      >
        <option value="">All</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </th>
  );

  const getUnique = (arr, key) => {
    if (!arr || !Array.isArray(arr)) return [];
    const set = new Set();
    arr.forEach((p) => {
      if (p && p[key]) set.add(p[key]);
    });
    return [...set];
  };

  const parseDate = (dateStr) => {
    if (!dateStr) return null;
    const [day, month, year] = dateStr.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date;
  };

  const handleFromDateChange = (e) => setFromDate(e.target.value);
  const handleToDateChange = (e) => setToDate(e.target.value);

  const filteredPlayers = (players.length > 0 ? players : uploadData).filter(
    (p) => {
      return (
        (!filterId || p.id === filterId) &&
        (!filterName || p.name === filterName) &&
        (!filterRole || p.role === filterRole) &&
        (!filterHq || p.hq === filterHq) &&
        (!filterRegion || p.region === filterRegion) &&
        (!filterZone || p.zone === filterZone) &&
        (!filterTeamName || p.teamName === filterTeamName)
      );
    }
  );
  const filteredData = filteredPlayers;

  const removeFilter = () => {
    setFromDate("");
    setToDate("");
    setFilterId("");
    setFilterName("");
    setFilterRole("");
    setFilterHq("");
    setFilterRegion("");
    setFilterZone("");
    setFilterTeamName("");
  };

  const fetchPlayers = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");

      const res = await axios.get(
        `${BASE_URL}/api/admin/allPlayers?adminId=${
          user.id || user.adminId || Id
        }`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (res.data.success) {
        const { mrs = [], flms = [], slms = [], tlms = [] } = res.data.data;

        const formatted = [
          ...mrs.map((p) => ({
            id: p.mrId,
            name: p.mrName,
            role: "MR",
            hq: p.hq,
            region: p.region,
            zone: p.zone,
            teamName: p.teamName,
            doc: "",
            modified: p.updatedAt,
            _id: p._id || p.id,
            Role: "MR",
          })),
          ...flms.map((p) => ({
            id: p.flmId,
            name: p.flmName,
            role: "FLM",
            hq: p.hq,
            region: p.region,
            zone: p.zone,
            teamName: p.teamName,
            doc: p.mrCount,
            modified: p.updatedAt,
            _id: p._id || p.id,
            Role: "FLM",
          })),
          ...slms.map((p) => ({
            id: p.slmId,
            name: p.slmName,
            role: "SLM",
            hq: p.hq,
            region: p.region,
            zone: p.zone,
            teamName: p.teamName || "",
            doc: "",
            modified: p.updatedAt,
            _id: p._id || p.id,
            Role: "SLM",
          })),
          ...tlms.map((p) => ({
            id: p.tlmId,
            name: p.tlmName,
            role: "TLM",
            hq: p.hq,
            region: p.region || "",
            zone: p.zone,
            teamName: p.teamName || "",
            doc: "",
            modified: p.updatedAt,
            _id: p._id || p.id,
            Role: "TLM",
          })),
        ];

        setPlayers(formatted);
        setUploadData(formatted);
      }
    } catch (err) {
      console.error("Error fetching players:", err);
      toast.error("Failed to fetch players data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlayers();
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const exportToExcel = () => {
    const today = new Date();
    const formattedToday = `${today.getDate().toString().padStart(2, "0")}-${(
      today.getMonth() + 1
    )
      .toString()
      .padStart(2, "0")}-${today.getFullYear()}`;

    const data = filteredData.map((item, index) => {
      const baseData = {
        SrNo: filteredData.length - index,
        StartDate: item.startDate,
        EndDate: item.endDate,
        TeamA: item.teamA,
        TeamB: item.teamB,
        MatchType: item?.isTournament === true ? "Admin" : item.creatorRole,
        Cretor: item.creatorRole,
        TeamAScore: item?.MatchResult[0]?.teamAScore || "0",
        TeamBScore: item?.MatchResult[0]?.teamBScore || "0",
      };

      // Add DIGI-specific columns only if BusinessUnit is DIGI
      if (isDIGI) {
        baseData.MatchResult =
          formattedToday === item.startDate
            ? "Match is Live"
            : new Date(item.startDate.split("-").reverse().join("-")) > today
            ? "Upcoming Match"
            : item?.MatchResult[0]?.teamAScore ||
              item?.MatchResult[0]?.teamBScore
            ? `${
                item?.MatchResult[0]?.Result === "Draw"
                  ? "Draw"
                  : `${item?.MatchResult[0]?.Result} won by ${Math.abs(
                      parseInt(item?.MatchResult[0]?.teamAScore || 0) -
                        parseInt(item?.MatchResult[0]?.teamBScore || 0)
                    )}`
              }`
            : "Draw";
      }

      return baseData;
    });

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(workbook, worksheet, "MatchData");
    XLSX.writeFile(workbook, "MatchReport.xlsx");
  };

  function formatDateToDDMMYYYY(dateString) {
    const date = new Date(dateString);
    const day = String(date.getUTCDate()).padStart(2, "0");
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const year = date.getUTCFullYear();
    return `${day}-${month}-${year}`;
  }

  const OpenModalForApproval = async (playerData) => {
    try {
      setShowModal(true);
      // Use the player data directly if available, otherwise fetch from API
      if (playerData._id && playerData.Role) {
        const response = await axios.get(
          `http://192.168.1.6/api/getUserDataSingleUser/${playerData._id}/${playerData.Role}`
        );
        setEditData(response?.data?.User);
        setUserDetails({
          userId:
            response?.data?.User?.MRID ||
            response?.data?.User?.SLMEmpID ||
            response?.data?.User?.FLMEmpID ||
            response?.data?.User?.TLMEmpID,
          userName:
            response?.data?.User?.USERNAME ||
            response?.data?.User?.BDMName ||
            response?.data?.User?.SLMName ||
            response?.data?.User?.TLMName,
          HQ: response?.data?.User?.HQ,
          Region: response?.data?.User?.REGION,
          Zone: response?.data?.User?.ZONE,
          TeamName:
            response?.data?.User?.TEAMNAME || response?.data?.User?.TeamName,
        });
      } else {
        // Use data from the formatted player object
        setEditData({ Role: playerData.role || playerData.Role });
        setUserDetails({
          userId: playerData.id || "",
          userName: playerData.name || "",
          HQ: playerData.hq || playerData.HQ || "",
          Region: playerData.region || playerData.REGION || "",
          Zone: playerData.zone || playerData.ZONE || "",
          TeamName:
            playerData.teamName ||
            playerData.TEAMNAME ||
            playerData.TeamName ||
            "",
        });
      }
    } catch (error) {
      toast.error(error.message);
    }
  };

  const submitApprovalReport = async (UserData) => {
    try {
      const res = await axios.put(
        `http://192.168.1.6/api/updateUserDataSingleUser/${UserData?._id}/${UserData?.Role}`,
        {
          UserId: userDetails?.userId,
          Name: userDetails?.userName,
          HQ: userDetails?.HQ,
          Region: userDetails?.Region,
          Zone: userDetails?.Zone,
          TeamName: userDetails.TeamName,
        }
      );
      setTimeout(() => {
        window.location.reload();
      }, 1200);
      toast.success("User Updated Success", { duration: 2000 });
      setShowModal(false);
    } catch (error) {
      console.log(error);
      toast.error("Failed to Update UserData", { duration: 2000 });
    }
  };

  const handleTextField = (event) => {
    const { name, value } = event.target;
    setUserDetails({ ...userDetails, [name]: value });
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
              className="border-indigo-500 border-2 bg-cover bg-no-repeat mx-auto max-w-screen sm:w-[80vw] relative sm:left-[10px] h-[90vh] sm:bottom-5"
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
                        <div className="flex justify-center items-center gap-2">
                          <button
                            onClick={removeFilter}
                            className="p-2.5 rounded-lg border border-slate-300 hover:bg-slate-50"
                            title="Clear Filter"
                          >
                            <FaSyncAlt className="text-slate-600" />
                          </button>
                        </div>
                      </div>
                      <div className="sm:-mx-8 mt-2 px-2 pl-0 sm:px-8 py-0 overflow-auto">
                        <div className="sm:h-[85vh] inline-block min-w-full shadow rounded-lg">
                          {/* DESKTOP TABLE */}
                          <table
                            className="min-w-full leading-normal hidden sm:block"
                            id="doctorTable"
                          >
                            <thead>
                              <tr>
                                <th className="px-6 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                                  <span className="leading-tight">
                                    SR
                                    <br />
                                    NO.
                                  </span>
                                </th>

                                <ThFilter
                                  label="ID"
                                  value={filterId}
                                  onChange={setFilterId}
                                  options={getUnique(
                                    players.length > 0 ? players : uploadData,
                                    "id"
                                  )}
                                />

                                <ThFilter
                                  label="NAME"
                                  value={filterName}
                                  onChange={setFilterName}
                                  options={getUnique(
                                    players.length > 0 ? players : uploadData,
                                    "name"
                                  )}
                                />

                                <ThFilter
                                  label="ROLE"
                                  value={filterRole}
                                  onChange={setFilterRole}
                                  options={getUnique(
                                    players.length > 0 ? players : uploadData,
                                    "role"
                                  )}
                                />

                                <ThFilter
                                  label="HQ"
                                  value={filterHq}
                                  onChange={setFilterHq}
                                  options={getUnique(
                                    players.length > 0 ? players : uploadData,
                                    "hq"
                                  )}
                                />

                                <ThFilter
                                  label="REGION"
                                  value={filterRegion}
                                  onChange={setFilterRegion}
                                  options={getUnique(
                                    players.length > 0 ? players : uploadData,
                                    "region"
                                  )}
                                />

                                <ThFilter
                                  label="ZONE"
                                  value={filterZone}
                                  onChange={setFilterZone}
                                  options={getUnique(
                                    players.length > 0 ? players : uploadData,
                                    "zone"
                                  )}
                                />

                                <ThFilter
                                  label="TEAM NAME"
                                  value={filterTeamName}
                                  onChange={setFilterTeamName}
                                  options={getUnique(
                                    players.length > 0 ? players : uploadData,
                                    "teamName"
                                  )}
                                />
                              </tr>
                            </thead>
                            <tbody>
                              {filteredData.map((p, i) => (
                                <tr
                                  key={p._id || i}
                                  className="border bg-indigo-200 even:bg-indigo-100"
                                >
                                  <td className="px-18 py-1 text-center text-sm text-black">
                                    {i + 1}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black">
                                    {p.id ||
                                      p.MRID ||
                                      p.FLMEmpID ||
                                      p.SLMEmpID ||
                                      p.TLMEmpID ||
                                      "-"}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black whitespace-nowrap">
                                    {p.name ||
                                      p.USERNAME ||
                                      p.BDMName ||
                                      p.SLMName ||
                                      p.TLMName ||
                                      "-"}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black">
                                    {p.role || p.Role || "-"}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black">
                                    {p.hq || p.HQ || "-"}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black">
                                    {p.region || p.REGION || "-"}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black">
                                    {p.zone || p.ZONE || "-"}
                                  </td>
                                  <td className="px-18 py-1 text-center text-sm text-black">
                                    {p.teamName ||
                                      p.TEAMNAME ||
                                      p.TeamName ||
                                      "-"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>

                          {/* MOBILE TABLE */}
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
                                  Id
                                </th>
                                <th className="px-2 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider">
                                  Role
                                </th>
                                <th className="px-2 py-2 border-2 border-gray-500  text-center text-[10px] font-semibold text-gray-600 uppercase tracking-wider"></th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredData.map((p, index) => (
                                <React.Fragment key={p._id || index}>
                                  <tr className="border bg-indigo-200 even:bg-indigo-100">
                                    <td className="px-1 py-1  text-left text-sm text-black">
                                      {index + 1}
                                    </td>
                                    <td className="px-2 py-1  text-left text-sm text-black">
                                      {p.id ||
                                        p.MRID ||
                                        p.FLMEmpID ||
                                        p.SLMEmpID ||
                                        p.TLMEmpID ||
                                        "-"}
                                    </td>
                                    <td className="px-2 py-1  text-left text-sm text-black">
                                      {p.role || p.Role || "-"}
                                    </td>
                                    <td className="lg:hidden text-center border border-white px-1">
                                      <button
                                        className="text-blue-500 lg:hidden"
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
                                            <strong>Name:</strong>{" "}
                                            {p.name ||
                                              p.USERNAME ||
                                              p.BDMName ||
                                              p.SLMName ||
                                              p.TLMName ||
                                              "-"}
                                          </div>
                                          <div>
                                            <strong>HQ:</strong>{" "}
                                            {p.hq || p.HQ || "-"}
                                          </div>
                                          <div>
                                            <strong>Region:</strong>{" "}
                                            {p.region || p.REGION || "-"}
                                          </div>
                                          <div>
                                            <strong>Zone:</strong>{" "}
                                            {p.zone || p.ZONE || "-"}
                                          </div>
                                          <div>
                                            <strong>TeamName:</strong>{" "}
                                            {p.teamName ||
                                              p.TEAMNAME ||
                                              p.TeamName ||
                                              "-"}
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

      {showModal && (
        <div className="fixed inset-0 z-10 bg-gray-600 bg-opacity-50 flex justify-center items-center">
          <div className="bg-white w-200 p-4 rounded-lg">
            <div className="flex justify-between items-center">
              <h2 className="text-lg text-center font-bold">Edit</h2>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="40"
                height="40"
                fill="currentColor"
                className="bi bi-x cursor-pointer"
                viewBox="0 0 16 16"
                onClick={() => setShowModal(false)}
              >
                <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708" />
              </svg>
            </div>

            <div className="flex justify-center gap-10 mb-4">
              <div className="w-full">
                <label className="leading-loose text-black">
                  ID<span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  name="userId"
                  onChange={handleTextField}
                  value={userDetails?.userId || ""}
                  className="px-2 py-2 border-2  w-full sm:text-sm rounded-md focus:outline-none text-gray-600"
                ></input>
              </div>
              <div className="w-full">
                <label className="leading-loose text-black">
                  Name<span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  name="userName"
                  onChange={handleTextField}
                  value={userDetails?.userName || ""}
                  className="px-2 py-2 border-2  w-full sm:text-sm rounded-md focus:outline-none text-gray-600"
                ></input>
              </div>
            </div>

            <div className="flex justify-center gap-10 mb-4">
              <div className="w-full">
                <label className="leading-loose text-black">
                  HQ<span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  name="HQ"
                  onChange={handleTextField}
                  value={userDetails?.HQ || ""}
                  className="px-2 py-2 border-2  w-full sm:text-sm rounded-md focus:outline-none text-gray-600"
                ></input>
              </div>

              {editData.Role === "TLM" ? (
                <div className="w-full">
                  <label className="leading-loose text-black">
                    Zone<span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    name="Zone"
                    onChange={handleTextField}
                    value={userDetails?.Zone || ""}
                    className="px-2 py-2 border-2  w-full sm:text-sm rounded-md focus:outline-none text-gray-600"
                  ></input>
                </div>
              ) : (
                <>
                  <div className="w-full">
                    <div>
                      {editData.Role === "TLM" ? (
                        ""
                      ) : (
                        <>
                          <label className="leading-loose text-black">
                            Region<span className="text-red-600">*</span>
                          </label>
                          <input
                            type="text"
                            name="Region"
                            onChange={handleTextField}
                            value={userDetails?.Region || ""}
                            className="px-2 py-2 border-2  w-full sm:text-sm rounded-md focus:outline-none text-gray-600"
                          ></input>
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-center gap-10 mb-4">
              {editData.Role === "TLM" ? (
                ""
              ) : (
                <div className="w-full">
                  <label className="leading-loose text-black">
                    Zone<span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    name="Zone"
                    onChange={handleTextField}
                    value={userDetails?.Zone || ""}
                    className="px-2 py-2 border-2  w-full sm:text-sm rounded-md focus:outline-none text-gray-600"
                  ></input>
                </div>
              )}
              <div className="w-full">
                <label className="leading-loose text-black">
                  TeamName<span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  name="TeamName"
                  onChange={handleTextField}
                  value={userDetails?.TeamName || ""}
                  className="px-2 py-2 border-2  w-full sm:text-sm rounded-md focus:outline-none text-gray-600"
                ></input>
              </div>
            </div>

            <div className="flex justify-center items-center">
              <button
                className={`px-4 py-2 mt-4 rounded text-white bg-gradient-to-r from-customGradientButtonStart to-customGradientButtonEnd`}
                onClick={() => submitApprovalReport(editData)}
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default PlayersPresent;
