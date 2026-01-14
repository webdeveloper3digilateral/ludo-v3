import React, { useEffect, useState, Fragment } from "react";
import { RotatingLines } from "react-loader-spinner";
import Sidebar from "../Sidebar/Sidebar";
import Header from "../Header/Header";
import toast, { Toaster } from "react-hot-toast";
import axios from "axios";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import BackGroundImg from "../../assets/bg.png";
import {
  FaSearch,
  FaFilter,
  FaDownload,
  FaFileDownload,
  FaChevronDown,
  FaChevronUp,
  FaSyncAlt,
  FaCalendarAlt,
} from "react-icons/fa";
import JSZip from "jszip";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.6:4452";

const Reports = () => {
  const pageName = "Reports";
  const [loading, setLoading] = useState(false);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [uploadData, setUploadData] = useState([]);
  const [uploads, setUploads] = useState([]);
  const [total, setTotal] = useState(0);
  const [activityTypes, setActivityTypes] = useState([]);
  const [expandedRows, setExpandedRows] = useState(new Set());

  const [usernameOptions, setUsernameOptions] = useState([]);
  const [selectedUsername, setSelectedUsername] = useState("");
  const [hqOptions, setHqOptions] = useState([]);
  const [selectedHQ, setSelectedHQ] = useState("");
  const [selectedChallenger, setSelectedChallenger] = useState("");
  const [selectChallengerOption, setSelectChallengerOption] = useState([]);
  const [zoneOptions, setZONEOptions] = useState([]);
  const [selectedZONE, setSelectedZONE] = useState("");
  const [regionOptions, setRegionOptions] = useState([]);
  const [selectedRegion, setSelectedRegion] = useState("");
  const [teamNameOptions, setTeamNameOptions] = useState([]);
  const [selectedTeamName, setSelectedTeamName] = useState("");
  const [specialityOptions, setSpecialityOptions] = useState([]);
  const [selectedSpeciality, setSelectedSpeciality] = useState("");
  const [brandNameOptions, setBrandNameOptions] = useState([]);
  const [selectedBrandName, setSelectedBrandName] = useState("");
  const [pointsOptions, setPointsOptions] = useState([]);
  const [selectedPoints, setSelectedPoints] = useState("");
  const [selectedPreviousTeam, setSelectedPrevTeam] = useState("");
  const [selectPreviousTeam, setSelectPreviousTeam] = useState([]);

  const [selectedOpponentTeam, setSelectedOppTeam] = useState("");
  const [selectOpponentTeam, setSelectOpponentTeam] = useState([]);

  const Id = localStorage.getItem("UserId");
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  const [searchQuery, setSearchQuery] = useState("");
  const [search, setSearch] = useState("");
  const [mrId, setMrId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [filterMrId, setFilterMrId] = useState("");
  const [filterMrName, setFilterMrName] = useState("");
  const [filterHq, setFilterHq] = useState("");
  const [filterRegion, setFilterRegion] = useState("");
  const [filterZone, setFilterZone] = useState("");
  const [filterTeamName, setFilterTeamName] = useState("");
  const [filterDrName, setFilterDrName] = useState("");
  const [filterSpeciality, setFilterSpeciality] = useState("");
  const [filterMobNo, setFilterMobNo] = useState("");
  const [filterScCode, setFilterScCode] = useState("");
  const [filterBrandName, setFilterBrandName] = useState("");
  const [filterCampName, setFilterCampName] = useState("");
  const [filterActivityType, setFilterActivityType] = useState("");

  const BusinessUnit = localStorage.getItem("BusinessUnit");

  // NEW: Check if business unit is DIGI to show/hide columns
  const isDIGI = BusinessUnit === "DIGI";

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setSearch(e.target.value);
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
        {(options || []).map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </th>
  );

  const getUnique = (rows, key) => {
    if (!rows || !Array.isArray(rows)) return [];
    const set = new Set();
    rows.forEach((r) => {
      if (r && r[key] !== null && r[key] !== undefined && r[key] !== "") {
        set.add(r[key]);
      }
    });
    return [...set];
  };

  const parseActivityDetails = (activitySpecificDetails) => {
    if (!activitySpecificDetails) return {};
    try {
      if (typeof activitySpecificDetails === "string") {
        return JSON.parse(activitySpecificDetails);
      }
      return activitySpecificDetails;
    } catch (error) {
      console.error("Error parsing activitySpecificDetails:", error);
      return {};
    }
  };

  const formatFieldLabel = (fieldName) => {
    return fieldName
      .replace(/([A-Z])/g, " $1")
      .replace(/^./, (str) => str.toUpperCase())
      .trim();
  };

  const getActivityFields = (upload) => {
    const details = parseActivityDetails(upload.activitySpecificDetails);
    return {
      brandName: details.brandName || details.brand || "",
      campName: details.campName || details.camp || "",
      activityType: upload.type || "",
      ...details,
    };
  };

  const getDynamicActivityFields = (upload) => {
    const details = parseActivityDetails(upload.activitySpecificDetails);
    if (!details || Object.keys(details).length === 0) return [];

    const skipFields = new Set([
      "brandName",
      "brand",
      "campName",
      "camp",
      "brandId",
      "campId",
      "drName",
      "scCode",
      "speciality",
      "mobNo",
      "type",
    ]);

    const uploadType = upload.type?.toLowerCase() ?? "";
    const activityType = activityTypes.find(
      (at) => at.typeName?.toLowerCase() === uploadType
    );

    const activityFields = activityType?.activitySpecificFields || [];
    const fieldNames = new Set(activityFields.map((f) => f.fieldName));

    return Object.keys(details)
      .filter((key) => {
        if (skipFields.has(key)) return false;
        if (activityFields.length > 0) {
          return fieldNames.has(key);
        }
        return true;
      })
      .map((key) => ({
        fieldName: key,
        label: formatFieldLabel(key),
        value:
          details[key] !== null &&
          details[key] !== undefined &&
          details[key] !== ""
            ? String(details[key])
            : "—",
      }));
  };

  const toggleRowExpansion = (uploadId) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(uploadId)) {
      newExpanded.delete(uploadId);
    } else {
      newExpanded.add(uploadId);
    }
    setExpandedRows(newExpanded);
  };

  const formatDate = (iso) => {
    if (!iso) return "-";
    const d = new Date(iso);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "approved":
        return "bg-green-100 text-green-800";
      case "rejected":
        return "bg-red-100 text-red-800";
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getDownloadUrl = (uploadId) => {
    return `${BASE_URL}/api/admin/uploads/${uploadId}/download`;
  };

  const handleDownloadProof = async (upload) => {
    try {
      const token = localStorage.getItem("token");

      toast.loading("Preparing download...", { id: "proof-download" });

      try {
        const downloadUrl = getDownloadUrl(upload.id);
        const response = await axios.get(downloadUrl, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          responseType: "blob",
        });

        // Get filename from response headers or use default
        const contentDisposition = response.headers["content-disposition"];
        const contentType = response.headers["content-type"] || "";
        let fileName = `proof_${upload.id || upload.mrId}_${Date.now()}`;

        if (contentDisposition) {
          const fileNameMatch = contentDisposition.match(
            /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/i
          );
          if (fileNameMatch && fileNameMatch[1]) {
            fileName = fileNameMatch[1].replace(/['"]/g, "");
          }
        } else if (contentType.includes("zip")) {
          fileName = `proof_${upload.id || upload.mrId}_${Date.now()}.zip`;
        } else if (contentType.includes("image")) {
          const ext = contentType.split("/")[1] || "jpg";
          fileName = `proof_${upload.id || upload.mrId}_${Date.now()}.${ext}`;
        }

        const blob = new Blob([response.data], { type: contentType });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
        toast.success("File downloaded", { id: "proof-download" });
      } catch (error) {
        console.error("Download endpoint error:", error);
        if (error.response?.status === 404) {
          toast.error(
            "File not found. The upload may not have any associated files.",
            { id: "proof-download" }
          );
        } else {
          toast.error(
            error.response?.data?.message || "Failed to download file",
            { id: "proof-download" }
          );
        }
      }
    } catch (error) {
      console.error("Error downloading proof:", error);
      toast.error("Failed to download proof", { id: "proof-download" });
    }
  };

  const parseDate = (dateStr) => {
    if (!dateStr) return null;
    const [day, month, year] = dateStr.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date;
  };

  const handleFromDateChange = (e) => {
    setFromDate(e.target.value);
    setDateFrom(e.target.value);
  };
  const handleToDateChange = (e) => {
    setToDate(e.target.value);
    setDateTo(e.target.value);
  };

  const filteredData = (uploadData || []).flatMap((upload) => {
    if (!upload) return [];
    const isUsernameMatch =
      !selectedUsername || upload.USERNAME === selectedUsername;
    const isHQMatch = !selectedHQ || upload.HQ === selectedHQ;
    const isZONEMatch = !selectedZONE || upload.ZONE === selectedZONE;
    const isRegionMatch = !selectedRegion || upload.REGION === selectedRegion;
    const isTeamNameMatch =
      !selectedTeamName || upload.TEAMNAME === selectedTeamName;

    if (
      !isUsernameMatch ||
      !isHQMatch ||
      !isZONEMatch ||
      !isRegionMatch ||
      !isTeamNameMatch
    ) {
      return [];
    }

    const filteredChallenger = (upload.MRUploadedData || []).filter((data) => {
      const isRoleMatch =
        !selectedChallenger || data.role === selectedChallenger;

      const isPreviousTeamMatch =
        !selectedPreviousTeam ||
        (data.role === "Initiator" && selectedPreviousTeam === data.teamA) ||
        (data.role === "Acceptor" && selectedPreviousTeam === data.teamB);

      const isOpponentTeamMatch =
        !selectedOpponentTeam ||
        (data.role === "Initiator" && selectedOpponentTeam === data.teamB) ||
        (data.role === "Acceptor" && selectedOpponentTeam === data.teamA);

      return isRoleMatch && isPreviousTeamMatch && isOpponentTeamMatch;
    });

    if (!filteredChallenger.length) return [];

    const filteredUploads = filteredChallenger.filter((data) => {
      // UPDATED: Enhanced search to include MRID and MR Name
      const isDrNameMatch =
        !searchQuery ||
        data.DrName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        data.ScCode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        upload.TEAMNAME?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        upload.MRID?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        upload.USERNAME?.toLowerCase().includes(searchQuery.toLowerCase());

      const isSpecialityMatch =
        !selectedSpeciality || data.Specility === selectedSpeciality;
      const isBrandNameMatch =
        !selectedBrandName || data.BrandName === selectedBrandName;
      const isPointsMatch = !selectedPoints || data.Points === selectedPoints;

      const parsedCreationDate = parseDate(data.DateOfCreation);

      const from = fromDate ? new Date(fromDate) : null;
      const to = toDate ? new Date(toDate) : null;

      if (from) from.setHours(0, 0, 0, 0);
      if (to) to.setHours(23, 59, 59, 999);

      const isWithinDateRange =
        (!from || parsedCreationDate >= from) &&
        (!to || parsedCreationDate <= to);

      return (
        isSpecialityMatch &&
        isBrandNameMatch &&
        isDrNameMatch &&
        isWithinDateRange &&
        isPointsMatch
      );
    });

    return filteredUploads.length
      ? [{ ...upload, MRUploadedData: filteredUploads }]
      : [];
  });

  const removeFilter = () => {
    setFromDate("");
    setToDate("");
    setDateFrom("");
    setDateTo("");
    setSelectedUsername("");
    setSelectedHQ("");
    setSelectedZONE("");
    setSelectedRegion("");
    setSelectedTeamName("");
    setSelectedSpeciality("");
    setSelectedBrandName("");
    setSelectedPoints("");
    setSearchQuery("");
    setSearch("");
    setMrId("");
    setSelectedChallenger("");
    setSelectedPrevTeam("");
    setSelectedOppTeam("");
    setFilterMrId("");
    setFilterMrName("");
    setFilterHq("");
    setFilterRegion("");
    setFilterZone("");
    setFilterTeamName("");
    setFilterDrName("");
    setFilterSpeciality("");
    setFilterMobNo("");
    setFilterScCode("");
    setFilterBrandName("");
    setFilterCampName("");
    setFilterActivityType("");
  };

  const fetchUploads = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");
      const user = JSON.parse(localStorage.getItem("user") || "{}");

      const params = new URLSearchParams({
        adminId: user.id || user.adminId || Id || "",
      });

      const mergedType = filterActivityType;
      if (mergedType) params.append("type", mergedType);

      if (search) params.append("search", search);
      const finalMrId = filterMrId || mrId;
      if (finalMrId) params.append("mrId", finalMrId);
      if (dateFrom) params.append("dateFrom", dateFrom);
      if (dateTo) params.append("dateTo", dateTo);
      if (filterMrName) params.append("mrName", filterMrName);
      if (filterHq) params.append("hq", filterHq);
      if (filterRegion) params.append("region", filterRegion);
      if (filterZone) params.append("zone", filterZone);
      if (filterTeamName) params.append("teamName", filterTeamName);
      if (filterDrName) params.append("drName", filterDrName);
      if (filterSpeciality) params.append("speciality", filterSpeciality);
      if (filterMobNo) params.append("mobNo", filterMobNo);
      if (filterScCode) params.append("scCode", filterScCode);
      if (filterBrandName) params.append("brandName", filterBrandName);
      if (filterCampName) params.append("campName", filterCampName);

      const response = await axios.get(
        `${BASE_URL}/api/admin/uploads?${params}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        // Sort uploads by date and time (newest first)
        const sortedUploads = [...(response.data.data.uploads || [])].sort(
          (a, b) => {
            // Parse date and time for comparison
            const parseDateTime = (upload) => {
              if (!upload.dateOfUpload) return new Date(0);

              let date;

              // Try parsing as ISO date string first (most common from API)
              date = new Date(upload.dateOfUpload);

              // If that fails, try DD-MM-YYYY format
              if (isNaN(date.getTime())) {
                const parts = upload.dateOfUpload.split("-");
                if (parts.length === 3) {
                  const [day, month, year] = parts.map(Number);
                  date = new Date(year, month - 1, day);
                } else {
                  return new Date(0);
                }
              }

              // Add time if available (format: HH:MM:SS or HH:MM)
              if (upload.timeOfUpload) {
                const timeParts = upload.timeOfUpload.split(":").map(Number);
                date.setHours(
                  timeParts[0] || 0,
                  timeParts[1] || 0,
                  timeParts[2] || 0
                );
              }

              return date;
            };

            const dateA = parseDateTime(a);
            const dateB = parseDateTime(b);

            // Sort descending (newest first)
            return dateB.getTime() - dateA.getTime();
          }
        );

        setUploads(sortedUploads);
        setTotal(response.data.data.total);
        setUploadData(sortedUploads);
      }
    } catch (error) {
      console.error("Error fetching uploads:", error);
      toast.error("Failed to fetch uploads data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchActivityTypes = async () => {
      try {
        const token = localStorage.getItem("token");
        const response = await axios.get(
          `${BASE_URL}/api/admin/activity-types?isActive=true`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (response.data.success) {
          const extracted = response.data.data?.activityTypes || [];
          setActivityTypes(extracted);
        }
      } catch (error) {
        console.error("Failed to fetch activity types:", error);
      }
    };

    fetchActivityTypes();
  }, []);

  useEffect(() => {
    fetchUploads();
  }, [
    search,
    mrId,
    dateFrom,
    dateTo,
    filterMrId,
    filterMrName,
    filterHq,
    filterRegion,
    filterZone,
    filterTeamName,
    filterDrName,
    filterSpeciality,
    filterMobNo,
    filterScCode,
    filterBrandName,
    filterCampName,
    filterActivityType,
  ]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const exportToExcel = async () => {
    try {
      toast.loading("Preparing Excel file...", { id: "excel-download" });
      const token = localStorage.getItem("token");
      const user = JSON.parse(localStorage.getItem("user") || "{}");

      const params = new URLSearchParams({
        adminId: user.id || user.adminId || Id || "",
        limit: "10000",
        offset: "0",
      });

      const mergedType = filterActivityType;
      if (mergedType) params.append("type", mergedType);
      if (search) params.append("search", search);
      const finalMrId = filterMrId || mrId;
      if (finalMrId) params.append("mrId", finalMrId);
      if (dateFrom) params.append("dateFrom", dateFrom);
      if (dateTo) params.append("dateTo", dateTo);
      if (filterMrName) params.append("mrName", filterMrName);
      if (filterHq) params.append("hq", filterHq);
      if (filterRegion) params.append("region", filterRegion);
      if (filterZone) params.append("zone", filterZone);
      if (filterTeamName) params.append("teamName", filterTeamName);
      if (filterDrName) params.append("drName", filterDrName);
      if (filterSpeciality) params.append("speciality", filterSpeciality);
      if (filterMobNo) params.append("mobNo", filterMobNo);
      if (filterScCode) params.append("scCode", filterScCode);
      if (filterBrandName) params.append("brandName", filterBrandName);
      if (filterCampName) params.append("campName", filterCampName);

      const response = await axios.get(
        `${BASE_URL}/api/admin/uploads?${params}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success && response.data.data.uploads) {
        const uploads = response.data.data.uploads;
        const headers = [
          "SR.NO",
          "MR ID",
          "MR NAME",
          "HQ",
          "REGION",
          "ZONE",
          "TEAM NAME",
          "DOCTOR NAME",
          "SPECIALITY",
          "MOBILE NUMBER",
          "SC CODE",
          "ACTIVITY TYPE",
          "BRAND NAME",
          "CAMP NAME",
          "POINTS",
          "DICE ROLL",
          "APPROVAL STATUS",
          "UPLOAD DATE",
          "UPLOAD TIME",
        ];

        const rows = uploads.map((upload, index) => {
          const activityFields = getActivityFields(upload);
          return [
            index + 1,
            upload.mrId || "",
            upload.mrName || "",
            upload.hq || "",
            upload.region || "",
            upload.zone || "",
            upload.teamName || "",
            upload.drName || "",
            upload.speciality || "",
            upload.mobNo || "",
            upload.scCode || "",
            activityFields.activityType || "",
            activityFields.brandName || "",
            activityFields.campName || "",
            upload.points || 0,
            upload.diceRollBalance || 0,
            upload.status || "",
            formatDate(upload.dateOfUpload),
            upload.timeOfUpload || "",
          ];
        });

        const csvContent = [
          headers.join(","),
          ...rows.map((row) =>
            row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
          ),
        ].join("\n");

        const blob = new Blob(["\ufeff" + csvContent], {
          type: "text/csv;charset=utf-8;",
        });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute(
          "download",
          `reports_${new Date().toISOString().split("T")[0]}.csv`
        );
        document.body.appendChild(link);
        link.click();
        link.remove();
        toast.success("File downloaded successfully", { id: "excel-download" });
      } else {
        toast.error("No data to export", { id: "excel-download" });
      }
    } catch (error) {
      console.error("Error downloading file:", error);
      toast.error("Failed to download file", { id: "excel-download" });
    }
  };

  const downloadInvoiceImage = async (imageUrl) => {
    try {
      const downloadUrl = `http://192.168.1.6/uploads/${imageUrl}`;

      const link = document.createElement("a");
      link.href = downloadUrl;
      link.setAttribute("download", imageUrl);
      link.setAttribute("target", "_blank"); // Optional: opens in new tab if download fails
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error("Failed to download the image:", error);
    }
  };

  const safeMultiply = (...args) => {
    const numbers = args.map((v) => parseInt(v) || 0).filter((n) => n > 0);
    return numbers.length === 0 ? 0 : numbers.reduce((a, b) => a * b, 1);
  };
  const sortedUploads = React.useMemo(() => {
    return [...(uploads || [])].sort((a, b) => {
      const toTs = (u) => {
        if (!u?.dateOfUpload) return 0;

        // ✅ dateOfUpload = DD-MM-YYYY
        const [dd, mm, yyyy] = u.dateOfUpload.split("-").map(Number);

        // ✅ timeOfUpload = HH:mm:ss
        const [hh = 0, mi = 0, ss = 0] = (u.timeOfUpload || "00:00:00")
          .split(":")
          .map(Number);

        return new Date(yyyy, mm - 1, dd, hh, mi, ss).getTime();
      };

      return toTs(b) - toTs(a); // 🔥 newest first
    });
  }, [uploads]);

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
              className="border-indigo-500 border-2 bg-cover bg-no-repeat mx-auto max-w-screen sm:w-[80vw] relative sm:left-[10px] sm:bottom-5"
            >
              <div className="overflow-y-auto max-h-screen sm:w-full w-full rounded-2xl shadow-md h-[90vh]">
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
                      <div className="flex flex-col sm:flex-row justify-center sm:justify-around items-center gap-2">
                        <div className="flex justify-center items-center gap-2">
                          {/* UPDATED: Search placeholder with MRID and MR Name */}
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={handleSearchChange}
                            placeholder="Search MRID, MR Name, Doctor Name, Customer Code, Team"
                            className="sm:ml-5 px-4 py-2 w-[240px] sm:w-[480px] border-2 border-gray-500 text-sm sm:text-base"
                          />
                          <div className="mr-4 sm:mt-0" title="Clear Filter">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 16 16"
                              fill="currentColor"
                              className="bi bi-arrow-clockwise w-6 sm:w-8 h-6 sm:h-8"
                              style={{ color: "gray", cursor: "pointer" }}
                              onClick={removeFilter}
                            >
                              <path
                                fillRule="evenodd"
                                d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2z"
                              />
                              <path
                                fillRule="evenodd"
                                d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966a.25.25 0 0 1 0 .384l-2.36 1.966a.25.25 0 0 1-.41-.192z"
                              />
                            </svg>
                          </div>
                        </div>
                        <div className="flex justify-center items-center">
                          <div className="flex justify-center items-center mr-4 sm:ml-16 ">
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
                          <div className="flex justify-center items-center mr-4 ">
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
                            className="text-white  focus:ring-4 bg-gradient-to-r bg-gradient-to-r from-[#1c3a82] to-[#000078] shadow-sm font-medium rounded-full text-xs sm:text-sm px-3 py-2 m-2 sm:mr-16 sm:px-5 sm:py-2 focus:outline-none border-2 whitespace-nowrap"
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
                                <th className="px-6 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  SR.NO
                                </th>

                                <ThFilter
                                  label="MR ID"
                                  value={filterMrId}
                                  onChange={setFilterMrId}
                                  options={getUnique(uploads, "mrId")}
                                />

                                <ThFilter
                                  label="MR NAME"
                                  value={filterMrName}
                                  onChange={setFilterMrName}
                                  options={getUnique(uploads, "mrName")}
                                />

                                <ThFilter
                                  label="HQ"
                                  value={filterHq}
                                  onChange={setFilterHq}
                                  options={getUnique(uploads, "hq")}
                                />

                                <ThFilter
                                  label="REGION"
                                  value={filterRegion}
                                  onChange={setFilterRegion}
                                  options={getUnique(uploads, "region")}
                                />

                                <ThFilter
                                  label="ZONE"
                                  value={filterZone}
                                  onChange={setFilterZone}
                                  options={getUnique(uploads, "zone")}
                                />

                                <ThFilter
                                  label="TEAM NAME"
                                  value={filterTeamName}
                                  onChange={setFilterTeamName}
                                  options={getUnique(uploads, "teamName")}
                                />

                                <ThFilter
                                  label="DOCTOR NAME"
                                  value={filterDrName}
                                  onChange={setFilterDrName}
                                  options={getUnique(uploads, "drName")}
                                />

                                <ThFilter
                                  label="SPECIALITY"
                                  value={filterSpeciality}
                                  onChange={setFilterSpeciality}
                                  options={getUnique(uploads, "speciality")}
                                />

                                <ThFilter
                                  label="MOBILE"
                                  value={filterMobNo}
                                  onChange={setFilterMobNo}
                                  options={getUnique(uploads, "mobNo")}
                                />

                                <ThFilter
                                  label="SC CODE"
                                  value={filterScCode}
                                  onChange={setFilterScCode}
                                  options={getUnique(uploads, "scCode")}
                                />

                                <ThFilter
                                  label="ACTIVITY TYPE"
                                  value={filterActivityType}
                                  onChange={setFilterActivityType}
                                  options={(activityTypes || []).map(
                                    (at) => at.typeName
                                  )}
                                />

                                <ThFilter
                                  label="BRAND"
                                  value={filterBrandName}
                                  onChange={setFilterBrandName}
                                  options={getUnique(
                                    (uploads || []).map((u) => {
                                      const details = parseActivityDetails(
                                        u.activitySpecificDetails
                                      );
                                      return {
                                        brandName:
                                          details.brandName ||
                                          details.brand ||
                                          u.brandName ||
                                          "",
                                      };
                                    }),
                                    "brandName"
                                  )}
                                />

                                <ThFilter
                                  label="CAMP"
                                  value={filterCampName}
                                  onChange={setFilterCampName}
                                  options={getUnique(
                                    (uploads || []).map((u) => {
                                      const details = parseActivityDetails(
                                        u.activitySpecificDetails
                                      );
                                      return {
                                        campName:
                                          details.campName ||
                                          details.camp ||
                                          u.campName ||
                                          "",
                                      };
                                    }),
                                    "campName"
                                  )}
                                />

                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  POINTS
                                </th>
                                {/* <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">DICE</th> */}
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  DICE VALUE
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  STATUS
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  DATE
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  TIME
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  DOWNLOAD
                                </th>
                                <th className="px-10 py-2 border-2 border-gray-500 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                                  DETAILS
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {(sortedUploads || []).map((upload, index) => {
                                const activityFields =
                                  getActivityFields(upload);
                                const downloadUrl = getDownloadUrl(
                                  upload.id,
                                  user.id || user.adminId || Id
                                );
                                const dynamicFields =
                                  getDynamicActivityFields(upload);
                                const isExpanded = expandedRows.has(upload.id);
                                const hasActivityDetails =
                                  dynamicFields.length > 0;
                                return (
                                  <Fragment key={upload.id}>
                                    <tr className="border bg-indigo-200 even:bg-indigo-100">
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {index + 1}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.mrId || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.mrName || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.hq || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.region || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.zone || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.teamName || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.drName || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.speciality || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.mobNo || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.scCode || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black capitalize">
                                        {activityFields.activityType || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {activityFields.brandName || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {activityFields.campName || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm font-semibold text-black">
                                        {upload.points || 0}
                                      </td>
                                      {/* <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.diceRollBalance || 0}
                                      </td> */}
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.diceValue || 0}
                                      </td>
                                      <td className="px-18 py-1 text-center">
                                        <span
                                          className={`inline-flex px-2.5 py-1 text-xs font-semibold rounded-full ${getStatusColor(
                                            upload.status
                                          )}`}
                                        >
                                          {upload.status || "-"}
                                        </span>
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {formatDate(upload.dateOfUpload)}
                                      </td>
                                      <td className="px-18 py-1 text-center text-sm text-black">
                                        {upload.timeOfUpload || "-"}
                                      </td>
                                      <td className="px-18 py-1 text-center">
                                        <button
                                          onClick={() =>
                                            handleDownloadProof(upload)
                                          }
                                          className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 text-sm font-medium cursor-pointer"
                                          title="Download proof"
                                        >
                                          <FaFileDownload className="text-xs" />
                                        </button>
                                      </td>
                                      <td className="px-18 py-1 text-center">
                                        {hasActivityDetails ? (
                                          <button
                                            onClick={() =>
                                              toggleRowExpansion(upload.id)
                                            }
                                            className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 text-sm font-medium"
                                          >
                                            {isExpanded ? (
                                              <>
                                                <FaChevronUp className="text-xs" />
                                                Hide
                                              </>
                                            ) : (
                                              <>
                                                <FaChevronDown className="text-xs" />
                                                Show
                                              </>
                                            )}
                                          </button>
                                        ) : (
                                          <span className="text-sm text-slate-400">
                                            —
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                    {isExpanded && hasActivityDetails && (
                                      <tr
                                        key={`${upload.id}-details`}
                                        className="bg-slate-50"
                                      >
                                        <td colSpan={21} className="px-4 py-4">
                                          <div className="bg-white rounded-lg border border-slate-200 p-4">
                                            <h4 className="text-sm font-semibold text-slate-900 mb-3">
                                              Activity Specific Details
                                            </h4>
                                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                              {dynamicFields.map((field) => (
                                                <div
                                                  key={field.fieldName}
                                                  className="flex flex-col"
                                                >
                                                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
                                                    {field.label}
                                                  </span>
                                                  <span className="text-sm text-slate-900">
                                                    {field.value}
                                                  </span>
                                                </div>
                                              ))}
                                            </div>
                                          </div>
                                        </td>
                                      </tr>
                                    )}
                                  </Fragment>
                                );
                              })}
                            </tbody>
                          </table>

                          {/* Mobile View Table - Keep as is, add same conditional logic if needed */}
                          <table
                            className="min-w-full leading-normal sm:hidden text-xs"
                            id="doctorTable"
                          >
                            {/* Keep your existing mobile table code */}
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

export default Reports;
