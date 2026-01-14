
import { Fragment, useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { FaPlusCircle, FaEdit, FaCheckCircle, FaTimesCircle, FaClock } from "react-icons/fa";
import { IoMdDownload } from "react-icons/io";
import { MdReplay } from "react-icons/md";
import { IoClose } from "react-icons/io5";
import toast from "react-hot-toast";
import CustomDropdown from "../utils/CustomDropdown";
import { io } from "socket.io-client";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";
const getTodayISO = () => new Date().toISOString().slice(0, 10);

const Rejected = () => {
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

  const [rejectedPrescriptions, setRejectedPrescriptions] = useState([]);
  const [loadingRejected, setLoadingRejected] = useState(false);
  const [prescriptionDetails, setPrescriptionDetails] = useState({});
  const [loadingDetails, setLoadingDetails] = useState({});
  const [expandedPrescriptionId, setExpandedPrescriptionId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [useTodayFilter, setUseTodayFilter] = useState(true);
  const [refreshCounter, setRefreshCounter] = useState(0);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [selectedType, setSelectedType] = useState("");
  const [activityTypes, setActivityTypes] = useState([]);
  const [fetchingActivityTypes, setFetchingActivityTypes] = useState(false);

  const role = user?.role?.toLowerCase?.() ?? "";

  // Fetch activity types
  useEffect(() => {
    let cancelled = false;

    const fetchActivityTypes = async () => {
      if (!token) return;
      try {
        setFetchingActivityTypes(true);
        const { data } = await axios.get(
          `${BASE_URL}/api/mr/activity-types?isActive=true`,
          {
            headers: {
              Authorization: token ? `Bearer ${token}` : undefined,
            },
          }
        );

        if (!cancelled) {
          const extracted =
            data?.data?.activityTypes || data?.activityTypes || [];
          setActivityTypes(extracted);
        }
      } catch (error) {
        console.error("Failed to fetch activity types:", error);
        if (!cancelled) {
          setActivityTypes([]);
        }
      } finally {
        if (!cancelled) setFetchingActivityTypes(false);
      }
    };

    fetchActivityTypes();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const formatFilterDateLabel = (value) => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";
    return parsed.toLocaleDateString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const handleDateChange = (event) => {
    const value = event.target.value;
    if (!value) return;
    setSelectedDate(value);
    setUseTodayFilter(false);
    setIsDatePickerOpen(false);
  };

  const handleResetToToday = () => {
    setUseTodayFilter(true);
    setSelectedDate(getTodayISO());
    setIsDatePickerOpen(false);
  };

  useEffect(() => {
    if (!user?.id || role !== "mr" || !token) {
      return;
    }

    let cancelled = false;

    const extractList = (payload) => {
      if (Array.isArray(payload)) return payload;
      if (!payload || typeof payload !== "object") return [];
      if (Array.isArray(payload.prescriptions)) return payload.prescriptions;
      if (Array.isArray(payload.requests)) return payload.requests;
      if (Array.isArray(payload.data)) return extractList(payload.data);
      if (payload.data) return extractList(payload.data);
      return [];
    };

    const normalizeList = (items) =>
      items
        .map((item) => {
          if (!item || typeof item !== "object") return null;
          const id =
            item.id ??
            item.prescriptionId ??
            item._id ??
            item.requestId ??
            item.uuid;
          if (!id) return null;

          return {
            id: String(id),
            mrName:
              item.mrName ??
              item.mr?.name ??
              item.mr?.fullName ??
              item.userName ??
              "—",
            type: item.type ?? item.uploadType ?? "—",
            points:
              item.points ??
              item.totalPoints ??
              item.defaultRxnDuration ??
              item.score ??
              item.value ??
              "—",
            status: item.status ?? "—",
            attempts: item.attempts ?? 0,
            createdAt: item.createdAt ?? item.date ?? item.timestamp ?? null,
            dateOfUpload: item.dateOfUpload ?? item.date ?? null,
            timeOfUpload: item.timeOfUpload ?? item.time ?? null,
          };
        })
        .filter(Boolean);

    const fetchRejectedPrescriptions = async () => {
      try {
        setLoadingRejected(true);
        const params = new URLSearchParams();
        if (useTodayFilter) {
          params.append("today", "true");
        } else if (selectedDate) {
          params.append("date", selectedDate);
        }
        if (selectedType) {
          params.append("type", selectedType);
        }
        const urlParams = params.toString();
        
        // Fetch all uploads from all statuses
        const [pendingData, approvedData, rejectedData] = await Promise.all([
          axios.get(`${BASE_URL}/api/mr/${user.id}/uploads/pending${urlParams ? `?${urlParams}` : ""}`, {
            headers: { Authorization: token ? `Bearer ${token}` : undefined },
          }).catch(() => ({ data: [] })),
          axios.get(`${BASE_URL}/api/mr/${user.id}/uploads/approved${urlParams ? `?${urlParams}` : ""}`, {
            headers: { Authorization: token ? `Bearer ${token}` : undefined },
          }).catch(() => ({ data: [] })),
          axios.get(`${BASE_URL}/api/mr/${user.id}/uploads/rejected${urlParams ? `?${urlParams}` : ""}`, {
            headers: { Authorization: token ? `Bearer ${token}` : undefined },
          }).catch(() => ({ data: [] })),
        ]);

        if (!cancelled) {
          const pendingList = extractList(pendingData.data);
          const approvedList = extractList(approvedData.data);
          const rejectedList = extractList(rejectedData.data);
          
          // Normalize lists and ensure status is set correctly
          const normalizedPending = normalizeList(pendingList).map(item => ({
            ...item,
            status: item.status && item.status !== "—" ? item.status : "pending"
          }));
          const normalizedApproved = normalizeList(approvedList).map(item => ({
            ...item,
            status: item.status && item.status !== "—" ? item.status : "approved"
          }));
          const normalizedRejected = normalizeList(rejectedList).map(item => ({
            ...item,
            status: item.status && item.status !== "—" ? item.status : "rejected"
          }));
          
          // Combine all lists
          const allUploads = [
            ...normalizedPending,
            ...normalizedApproved,
            ...normalizedRejected,
          ];
          
          setRejectedPrescriptions(allUploads);
        }
      } catch (error) {
        console.error("Failed to fetch MR uploads:", error);
        if (!cancelled) {
          setRejectedPrescriptions([]);
        }
      } finally {
        if (!cancelled) setLoadingRejected(false);
      }
    };

    fetchRejectedPrescriptions();

    return () => {
      cancelled = true;
    };
  }, [
    role,
    token,
    user,
    selectedDate,
    useTodayFilter,
    refreshCounter,
    selectedType,
  ]);

  // Socket listener for upload status changes (approved/rejected)
  useEffect(() => {
    if (!user?.id || role !== "mr") {
      return;
    }

    const socket = io(BASE_URL, {
      autoConnect: true,
      reconnection: true,
    });

    socket.on("connect", () => {
      console.log("Socket connected for Rejected page");
    });

    socket.on("uploadStatusChanged", (data) => {
      // Check if the upload belongs to this MR
      if (data.mrId === user.id) {
        console.log("Upload status changed:", data);
        
        // Refresh the list
        const fetchRejectedPrescriptions = async () => {
          try {
            const params = new URLSearchParams();
            if (useTodayFilter) {
              params.append("today", "true");
            } else if (selectedDate) {
              params.append("date", selectedDate);
            }
            if (selectedType) {
              params.append("type", selectedType);
            }
            const urlParams = params.toString();
            
            // Fetch all uploads from all statuses
            const [pendingData, approvedData, rejectedData] = await Promise.all([
              axios.get(`${BASE_URL}/api/mr/${user.id}/uploads/pending${urlParams ? `?${urlParams}` : ""}`, {
                headers: { Authorization: token ? `Bearer ${token}` : undefined },
              }).catch(() => ({ data: [] })),
              axios.get(`${BASE_URL}/api/mr/${user.id}/uploads/approved${urlParams ? `?${urlParams}` : ""}`, {
                headers: { Authorization: token ? `Bearer ${token}` : undefined },
              }).catch(() => ({ data: [] })),
              axios.get(`${BASE_URL}/api/mr/${user.id}/uploads/rejected${urlParams ? `?${urlParams}` : ""}`, {
                headers: { Authorization: token ? `Bearer ${token}` : undefined },
              }).catch(() => ({ data: [] })),
            ]);

            const extractList = (payload) => {
              if (Array.isArray(payload)) return payload;
              if (!payload || typeof payload !== "object") return [];
              if (Array.isArray(payload.prescriptions)) return payload.prescriptions;
              if (Array.isArray(payload.requests)) return payload.requests;
              if (Array.isArray(payload.data)) return extractList(payload.data);
              if (payload.data) return extractList(payload.data);
              return [];
            };

            const normalizeList = (items) =>
              items
                .map((item) => {
                  if (!item || typeof item !== "object") return null;
                  const id =
                    item.id ??
                    item.prescriptionId ??
                    item._id ??
                    item.requestId ??
                    item.uuid;
                  if (!id) return null;

                  return {
                    id: String(id),
                    mrName:
                      item.mrName ??
                      item.mr?.name ??
                      item.mr?.fullName ??
                      item.userName ??
                      "—",
                    type: item.type ?? item.uploadType ?? "—",
                    points:
                      item.points ??
                      item.totalPoints ??
                      item.defaultRxnDuration ??
                      item.score ??
                      item.value ??
                      "—",
                    status: item.status ?? "—",
                    attempts: item.attempts ?? 0,
                    createdAt: item.createdAt ?? item.date ?? item.timestamp ?? null,
                    dateOfUpload: item.dateOfUpload ?? item.date ?? null,
                    timeOfUpload: item.timeOfUpload ?? item.time ?? null,
                  };
                })
                .filter(Boolean);

            const pendingList = extractList(pendingData.data);
            const approvedList = extractList(approvedData.data);
            const rejectedList = extractList(rejectedData.data);
            
            // Normalize lists and ensure status is set correctly
            const normalizedPending = normalizeList(pendingList).map(item => ({
              ...item,
              status: item.status && item.status !== "—" ? item.status : "pending"
            }));
            const normalizedApproved = normalizeList(approvedList).map(item => ({
              ...item,
              status: item.status && item.status !== "—" ? item.status : "approved"
            }));
            const normalizedRejected = normalizeList(rejectedList).map(item => ({
              ...item,
              status: item.status && item.status !== "—" ? item.status : "rejected"
            }));
            
            // Combine all lists
            const allUploads = [
              ...normalizedPending,
              ...normalizedApproved,
              ...normalizedRejected,
            ];
            
            setRejectedPrescriptions(allUploads);
          } catch (error) {
            console.error(`Failed to refresh uploads:`, error);
          }
        };

        fetchRejectedPrescriptions();
      }
    });

    socket.on("disconnect", () => {
      console.log("Socket disconnected from Rejected page");
    });

    return () => {
      socket.disconnect();
    };
  }, [user, role, token, selectedDate, useTodayFilter, selectedType]);

  const normalizeDetail = (payload, fallbackId) => {
    if (!payload || typeof payload !== "object") return null;
    if (payload.prescription)
      return normalizeDetail(payload.prescription, fallbackId);
    if (payload.data) return normalizeDetail(payload.data, fallbackId);

    const id =
      payload.id ??
      payload.prescriptionId ??
      payload._id ??
      payload.requestId ??
      fallbackId;

    // Parse activitySpecificDetails if it exists
    let activityDetails = {};
    if (payload.activitySpecificDetails) {
      try {
        activityDetails =
          typeof payload.activitySpecificDetails === "string"
            ? JSON.parse(payload.activitySpecificDetails)
            : payload.activitySpecificDetails;
      } catch (error) {
        console.error("Error parsing activitySpecificDetails:", error);
        activityDetails = {};
      }
    }

    // Helper function to get value with fallbacks
    const getValue = (primary, ...fallbacks) => {
      if (primary !== null && primary !== undefined && primary !== "")
        return primary;
      for (const fallback of fallbacks) {
        if (fallback !== null && fallback !== undefined && fallback !== "")
          return fallback;
      }
      return "—";
    };

    // Build base normalized object with common fields
    // Note: Backend already flattens activitySpecificDetails to top level, so payload.fieldName should work
    const normalized = {
      id: id ? String(id) : undefined,
      mrId: getValue(payload.mrId, payload.mr?.id, payload.mr?.code),
      mrName: getValue(
        payload.mrName,
        payload.mr?.name,
        payload.mr?.fullName,
        payload.userName
      ),
      mrZone: getValue(payload.mrZone, payload.zone, payload.mr?.zone),
      mrRegion: getValue(payload.mrRegion, payload.region, payload.mr?.region),
      mrHq: getValue(
        payload.mrHq,
        payload.hq,
        payload.headquarter,
        payload.headquarters,
        payload.mr?.hq
      ),
      doctorName: getValue(
        payload.drName,
        payload.doctorName,
        payload.doctor?.name,
        payload.doctor,
        activityDetails.drName
      ),
      type: getValue(payload.type, payload.uploadType),
      brandName: getValue(
        payload.brandName,
        payload.brand,
        payload.productName,
        payload.brand?.name,
        activityDetails.brandName
      ),
      campName: getValue(
        payload.campName,
        payload.camp?.name,
        activityDetails.campName
      ),
      speciality: getValue(
        payload.speciality,
        payload.specialty,
        activityDetails.speciality
      ),
      phone: getValue(
        payload.mobNo,
        payload.phone,
        payload.contact,
        activityDetails.mobNo
      ),
      status: getValue(payload.status, payload.currentStatus), // Database approval status (for header)
      // User-defined status field (if exists) will be in activitySpecificDetails and flattened separately
      reason: getValue(
        payload.reason,
        payload.rejectionReason,
        activityDetails.reason
      ), // Prefer reason, fallback to rejectionReason
      approverId: getValue(payload.approverId),
      approverRole: getValue(payload.approverRole),
      brandPoints: getValue(payload.brandPoints, payload.score),
      campPoints: getValue(payload.campPoints),
      campDefaultFactor: getValue(
        payload.campDefaultFactor,
        payload.camp?.defaultFactor,
        activityDetails.campDefaultFactor
      ),
      totalPoints: getValue(
        payload.totalPoints,
        payload.totalScore,
        payload.points
      ),
      rxnDuration: getValue(
        payload.rxnDuration,
        payload.defaultRxnDuration,
        payload.duration,
        activityDetails.rxnDuration
      ),
      noRxns: getValue(
        payload.noRxns,
        payload.rxns,
        payload.count,
        activityDetails.noRxns
      ),
      noOfUnits: getValue(payload.noOfUnits, activityDetails.noOfUnits),
      allValue: getValue(payload.allValue, activityDetails.allValue),
      noOfCamps: getValue(payload.noOfCamps, activityDetails.noOfCamps),
      chemistName: getValue(payload.chemistName, activityDetails.chemistName),
      unitFactor: getValue(payload.unitFactor),
      valueFactor: getValue(payload.valueFactor),
      countType: getValue(payload.countType, payload.brand?.countType),
      scCode: getValue(
        payload.scCode,
        payload.customerCode,
        activityDetails.scCode
      ),
      date: payload.dateOfUpload ?? payload.date ?? payload.createdAt ?? null,
      time: payload.timeOfUpload ?? payload.time ?? null,
      reviewDate:
        payload.reviewDate ?? payload.reviewedAt ?? payload.review_date ?? null,
      proofUrl:
        payload.uploadImage ??
        payload.prescriptionImage ??
        payload.imageUrl ??
        "",
    };

    // Store activitySpecificDetails for direct access to user-defined fields
    normalized.activitySpecificDetails = activityDetails;

    // Add all other fields from activitySpecificDetails dynamically
    // This ensures all dynamic fields (like dropdown values, custom fields) are available
    if (activityDetails && typeof activityDetails === "object") {
      Object.keys(activityDetails).forEach((key) => {
        // Skip fields that are already handled above or are internal IDs or database columns
        // Note: 'status' is allowed here if it's a user-defined field - it won't override
        // the database status because we set that above and it's already in normalized
        const skipKeys = [
          "brandId",
          "campId",
          "brandName",
          "campName",
          "drName",
          "scCode",
          "speciality",
          "mobNo",
          "rxnDuration",
          "campDefaultFactor",
          "defaultFactor",
          "defaultRxnDuration",
          "reason",
        ]; // Don't override reason from database, but allow user-defined status
        if (!skipKeys.includes(key)) {
          // For 'status', store it separately as userDefinedStatus to avoid conflict with database status
          // For other fields, add if not already set or if the existing value is "—"
          if (key === "status") {
            // Store user-defined status separately for easy access
            const value = activityDetails[key];
            normalized.userDefinedStatus =
              value !== null && value !== undefined && value !== ""
                ? value
                : null;
            // Also add to normalized with a check to not override database status
            if (normalized.status === undefined || normalized.status === "—") {
              normalized[key] = normalized.userDefinedStatus || "—";
            }
          } else {
            if (normalized[key] === undefined || normalized[key] === "—") {
              const value = activityDetails[key];
              normalized[key] =
                value !== null && value !== undefined && value !== ""
                  ? value
                  : "—";
            }
          }
        }
      });
    }

    // Also add any top-level fields from payload that might be dynamic fields
    Object.keys(payload).forEach((key) => {
      // Skip known fields and internal fields
      const knownFields = [
        "id",
        "mrId",
        "mrName",
        "mrZone",
        "mrRegion",
        "mrHq",
        "doctorName",
        "type",
        "brandName",
        "campName",
        "speciality",
        "phone",
        "status",
        "reason",
        "brandPoints",
        "campPoints",
        "campDefaultFactor",
        "unitFactor",
        "valueFactor",
        "countType",
        "totalPoints",
        "rxnDuration",
        "noRxns",
        "noOfUnits",
        "allValue",
        "noOfCamps",
        "chemistName",
        "scCode",
        "dateOfUpload",
        "timeOfUpload",
        "uploadImage",
        "prescriptionImage",
        "imageUrl",
        "defaultRxnDuration",
        "defaultFactor",
        "activitySpecificDetails",
        "mr",
        "brand",
        "camp",
        "doctor",
        "uploadType",
        "currentStatus",
        "rxns",
        "count",
        "customerCode",
        "score",
        "totalScore",
        "points",
        "duration",
        "date",
        "time",
        "createdAt",
        "prescriptionId",
        "_id",
        "requestId",
        "zone",
        "region",
        "hq",
        "headquarter",
        "headquarters",
        "specialty",
        "contact",
        "productName",
        "rejectionReason",
        "reviewDate",
        "reviewedAt",
        "review_date",
        "approverId",
        "approverRole",
      ];

      if (!knownFields.includes(key) && normalized[key] === undefined) {
        const value = payload[key];
        // Only add if it's a primitive value (string, number, boolean)
        if (
          value !== null &&
          value !== undefined &&
          (typeof value === "string" ||
            typeof value === "number" ||
            typeof value === "boolean")
        ) {
          normalized[key] = value === "" ? "—" : value;
        }
      }
    });

    return normalized;
  };

  const getDateParts = (value) => {
    if (!value) return { date: "—", time: "—" };
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return { date: "—", time: "—" };
    return {
      date: parsed.toLocaleDateString(),
      time: parsed.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
  };

  const handleFetchPrescriptionDetail = async (prescriptionId) => {
    if (!prescriptionId || !user?.id || role !== "mr") {
      return;
    }

    setLoadingDetails((prev) => ({ ...prev, [prescriptionId]: true }));

    try {
      // Find the prescription to get its status
      const prescription = rejectedPrescriptions.find(p => p.id === prescriptionId);
      const status = prescription?.status?.toLowerCase() ?? "pending";
      
      // Use the status to determine the correct endpoint
      const endpoint = `${BASE_URL}/api/mr/${user.id}/uploads/${status}/${prescriptionId}`;
      const { data } = await axios.get(endpoint, {
        headers: {
          Authorization: token ? `Bearer ${token}` : undefined,
        },
      });

      const detail = normalizeDetail(data, prescriptionId);
      if (!detail) throw new Error("Invalid upload response.");

      setPrescriptionDetails((prev) => ({
        ...prev,
        [prescriptionId]: detail,
      }));
    } catch (error) {
      console.error(`Failed to fetch prescription ${prescriptionId}:`, error);
      toast.error("Unable to fetch upload details.");
    } finally {
      setLoadingDetails((prev) => ({
        ...prev,
        [prescriptionId]: false,
      }));
    }
  };

  const handleTogglePrescription = async (prescriptionId) => {
    if (!prescriptionId) return;

    if (expandedPrescriptionId === prescriptionId) {
      setExpandedPrescriptionId(null);
      return;
    }

    setExpandedPrescriptionId(prescriptionId);

    if (!prescriptionDetails[prescriptionId]) {
      await handleFetchPrescriptionDetail(prescriptionId);
    }
  };

  const formatDate = (value) => {
    if (!value) return "—";
    const dateObj =
      typeof value === "string" || value instanceof Date
        ? new Date(value)
        : null;
    if (!dateObj || Number.isNaN(dateObj.getTime())) {
      return "—";
    }
    const day = String(dateObj.getDate()).padStart(2, "0");
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const year = String(dateObj.getFullYear()).slice(-2);
    return `${day}/${month}/${year}`;
  };

  const formatTime = (value) => {
    if (!value || typeof value !== "string") return "—";
    const trimmed = value.trim();
    if (!trimmed) return "—";
    if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
      return trimmed.slice(0, 5);
    }
    return trimmed;
  };

  const toTitleCase = (str) => {
    if (!str || typeof str !== "string") return str;
    return str
      .toLowerCase()
      .split(/\s+/)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  if (!user?.id) {
    return (
      <div className="min-h-screen bg-background p-4 pb-20">
        <h1 className="text-3xl font-bold text-foreground">Rejected Uploads</h1>
        <p className="mt-4 text-muted-foreground">
          Please sign in to view your rejected uploads.
        </p>
      </div>
    );
  }

  if (role !== "mr") {
    return (
      <div className="min-h-screen bg-background p-4 pb-20">
        <h1 className="text-3xl font-bold text-foreground">Rejected Uploads</h1>
        <p className="mt-4 text-muted-foreground">
          This section is available only for MR users. Head over to the{" "}
          <Link to="/actions" className="text-primary underline">
            Actions
          </Link>{" "}
          page if you need to review uploads.
        </p>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen  p-2 pb-20 text-slate-900 font-sans "
      style={{ backgroundImage: "url('/newAssets/bgMain.png')" }}
    >
      <div className="max-w-6xl mx-auto">
        <div className="rounded-xl border border-slate-200 bg-gradient-to-l from-[#6600cc] via-[#9966ff] to-[#6633ff] text-white shadow-inner shadow-indigo-200 px-2 py-2 shadow-sm backdrop-blur">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold sm:text-xl text-white">
                All Uploads
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <CustomDropdown
               style={{width:'105px', padding:'2px 2px'}}
                value={selectedType}
                onChange={(value) => setSelectedType(value)}
                options={activityTypes.map((type) => ({
                  value: type.typeName,
                  label: type.typeName
                    ? type.typeName.toLowerCase() === "pob"
                      ? "POB"
                      : type.typeName.charAt(0).toUpperCase() +
                        type.typeName.slice(1)
                    : type.typeName,
                }))}
                loading={fetchingActivityTypes}
                placeholder="All Types"
                showPlaceholderOption={true}
                size="md"
              />

              <button
                type="button"
                onClick={() => setIsDatePickerOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-1.5 py-0.5 text-left text-[11px] font-semibold text-slate-600 shadow-sm transition hover:border-primary hover:text-primary"
              >
                {/* <span className="text-[10px] uppercase tracking-wide text-slate-400">
                  Date
                </span> */}
                <span className="text-[12px] font-semibold text-slate-900">
                  {useTodayFilter
                    ? `${formatFilterDateLabel(selectedDate)}`
                    : formatFilterDateLabel(selectedDate)}
                </span>
              </button>
              {loadingRejected && (
                <span className="ml-3 text-[11px] text-slate-400">
                  Loading...
                </span>
              )}
              {isDatePickerOpen && (
                <div className="absolute right-3 top-full z-20 mt-1 w-60 rounded-xl border-slate-200 bg-[#1c3a82] p-2 text-[11px] text-slate-700 shadow-lg">
                  <label className="text-[10px] font-semibold uppercase tracking-wide text-white">
                    Pick A Date
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={handleDateChange}
                    className="mt-0.5 w-full rounded-lg border border-slate-500 px-2 py-1 text-[12px] text-white outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={handleResetToToday}
                    className="mt-1.5 w-full rounded-full border border-primary/40 bg-primary/5 px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-primary/10"
                  >
                    Reset To Today
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <section className="mt-2 space-y-2">
          <div className="rounded-2xl bg-gradient-to-l from-[#6362c5] via-[#998cff] to-[#6649ff] shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full table-auto divide-y divide-slate-200 text-[11px] leading-tight text-slate-600 sm:text-xs">
                <thead className="bg-gradient-to-r from-[#6600cc] via-[#9966ff] to-[#6633ff] text-white shadow-inner shadow-indigo-100 text-left text-slate-500 uppercase">
                  <tr>
                    <th className="px-2 py-2 font-semibold sm:px-2 sm:py-2">
                      MR Name
                    </th>
                    <th className="px-2 py-2 font-semibold sm:px-2 sm:py-2">
                      Type
                    </th>
                    {/* <th className="px-2 py-1.5 font-semibold sm:px-2 sm:py-2">
                      Points
                    </th> */}
                    <th className="px-2 py-2 font-semibold sm:px-2 sm:py-2">
                      Dice Value
                    </th>
                    <th className="px-2 py-2 font-semibold sm:px-2 sm:py-2">
                      Date
                    </th>
                    <th className="px-2 py-2 font-semibold sm:px-2 sm:py-2">
                      Time
                    </th>
                    <th
                      aria-hidden
                      className="px-2 py-2 sm:px-3 sm:py-3 text-center"
                    >
                      &nbsp;
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {loadingRejected ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-6 text-center text-white"
                      >
                        Fetching uploads...
                      </td>
                    </tr>
                  ) : rejectedPrescriptions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-6 text-center text-white"
                      >
                        {selectedType || useTodayFilter || selectedDate
                          ? "No data available for the selected filters."
                          : "No uploads found."}
                      </td>
                    </tr>
                  ) : (
                    rejectedPrescriptions.map((prescription, index) => {
                      const rawDate =
                        prescription?.dateOfUpload ?? prescription?.createdAt;
                      const rawTime =
                        prescription?.timeOfUpload ?? prescription?.time;

                      const isExpanded =
                        expandedPrescriptionId === prescription?.id;
                      const detail = prescriptionDetails[prescription?.id];
                      const isLoadingDetail =
                        loadingDetails[prescription?.id ?? ""] ?? false;

                      const displayMrName =
                        prescription?.mrName &&
                        String(prescription.mrName).trim()
                          ? toTitleCase(prescription.mrName)
                          : "—";
                      const getTypeLabel = (type) => {
                        if (!type || !String(type).trim()) return "—";
                        const normalizedType = String(type).toLowerCase();
                        if (normalizedType === "prescription") return "Rxn";
                        if (normalizedType === "pob") return "POB";
                        if (normalizedType === "camp") return "Camp";
                        return (
                          String(type).charAt(0).toUpperCase() +
                          String(type).slice(1)
                        );
                      };
                      const displayType = getTypeLabel(prescription?.type);
                      const displayPoints =
                        prescription?.points ?? prescription?.score ?? "—";
                      const displayDate = formatDate(
                        rawDate ?? prescription?.createdAt ?? null
                      );
                      const displayTime = formatTime(rawTime);

                      // Determine row color based on status and attempts
                      const status = prescription?.status?.toLowerCase() ?? "";
                      const attempts = Number(prescription?.attempts) ?? 0;
                      const isRejected = status === "rejected";
                      const isResubmitted = attempts > 0;
                      const rowBgColor = "hover:bg-slate-100/80";
                      
                      // Status icon styling
                      const getStatusIcon = () => {
                        if (status === "approved") {
                          return <FaCheckCircle className="h-4 w-4 text-emerald-500 sm:h-5 sm:w-5" />;
                        } else if (status === "rejected") {
                          return <FaTimesCircle className="h-4 w-4 text-rose-400 sm:h-5 sm:w-5" />;
                        } else {
                          return <FaClock className="h-4 w-4 text-amber-500 sm:h-5 sm:w-5" />;
                        }
                      };

                      return (
                        <Fragment
                          key={prescription?.id ?? `prescription-${index}`}
                        >
                          <tr 
                            className={`transition-colors cursor-pointer ${rowBgColor} ${isLoadingDetail ? 'opacity-60' : ''}`}
                            onClick={() => {
                              if (prescription?.id && !isLoadingDetail) {
                                handleTogglePrescription(prescription.id);
                              }
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if ((e.key === 'Enter' || e.key === ' ') && prescription?.id && !isLoadingDetail) {
                                e.preventDefault();
                                handleTogglePrescription(prescription.id);
                              }
                            }}
                            aria-label="View prescription details"
                          >
                            <td className="px-2 py-1.5 text-white sm:px-3 sm:py-2.5">
                              <span className="block break-words text-[12px] font-medium sm:text-sm">
                                {displayMrName}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 text-white sm:px-3 sm:py-2.5">
                              <span className="block break-words text-[12px] sm:text-sm">
                                {displayType}
                                {isResubmitted && (
                                  <span className="ml-1.5 inline-flex items-center rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] font-semibold text-blue-700 leading-none">
                                    ↻
                                  </span>
                                )}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 text-center text-white sm:px-3 sm:py-2.5">
                              <span className="inline-block rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-900 sm:px-3 sm:py-1 sm:text-sm">
                                {displayPoints}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 text-white sm:px-3 sm:py-2.5">
                              <span className="block whitespace-nowrap text-[12px] sm:text-sm">
                                {displayDate}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 text-white sm:px-3 sm:py-2.5">
                              <span className="block whitespace-nowrap text-[12px] sm:text-sm">
                                {displayTime}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 text-center sm:px-3 sm:py-2.5">
                              {isLoadingDetail ? (
                                <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-r-transparent sm:h-4 sm:w-4" />
                              ) : (
                                <span
                                  className="inline-flex items-center justify-center"
                                  title={status ? status.replace(/\b\w/g, (char) => char.toUpperCase()) : "Pending"}
                                  aria-label={status ? status.replace(/\b\w/g, (char) => char.toUpperCase()) : "Pending"}
                                >
                                  {getStatusIcon()}
                                </span>
                              )}
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-gradient-to-l from-[#1c3a82] via-[#58629e] to-[#371b8b]">
                              <td
                                colSpan={6}
                                className="px-3 py-3 sm:px-5 sm:py-4"
                              >
                                {isLoadingDetail && !detail ? (
                                  <p className="text-sm text-slate-500">
                                    Loading upload details...
                                  </p>
                                ) : detail ? (
                                  <RejectedDetailCard
                                    activityTypes={activityTypes}
                                    detail={detail}
                                    getDateParts={getDateParts}
                                    userId={user.id}
                                    token={token}
                                    onResubmitSuccess={() => {
                                      setExpandedPrescriptionId(null);
                                      setPrescriptionDetails((prev) => {
                                        const updated = { ...prev };
                                        delete updated[prescription?.id];
                                        return updated;
                                      });
                                      setRefreshCounter((prev) => prev + 1);
                                    }}
                                  />
                                ) : (
                                  <p className="text-sm text-destructive">
                                    Unable to load upload details.
                                  </p>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default Rejected;

const RejectedDetailCard = ({
  detail,
  getDateParts,
  userId,
  token,
  onResubmitSuccess,
  activityTypes = [],
}) => {
  const safeDetail = detail ?? {};
  const [selectedImage, setSelectedImage] = useState(null);
  const [isResubmitting, setIsResubmitting] = useState(false);

  const statusLower =
    safeDetail.status != null ? String(safeDetail.status).toLowerCase() : "";
  const statusClasses =
    statusLower === "approved"
      ? "border-emerald-200 bg-emerald-50 text-emerald-600"
      : statusLower === "rejected"
      ? "border-rose-200 bg-red-400 text-white"
      : "border-amber-200 bg-amber-50 text-amber-600";

  const statusLabel =
    safeDetail.status && typeof safeDetail.status === "string"
      ? safeDetail.status.replace(/\b\w/g, (char) => char.toUpperCase())
      : safeDetail.status ?? "—";

  const formatDetailDate = (value) => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";
    const day = String(parsed.getDate()).padStart(2, "0");
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const year = String(parsed.getFullYear()).slice(-2);
    return `${day}/${month}/${year}`;
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const fileName = file.name.toLowerCase();
      const fileType = file.type.toLowerCase();

      // Check if file is JPG or JPEG
      const isJpeg =
        fileType === "image/jpeg" ||
        fileType === "image/jpg" ||
        fileName.endsWith(".jpg") ||
        fileName.endsWith(".jpeg");

      if (!isJpeg) {
        toast.error("Please upload only JPG or JPEG format images.");
        e.target.value = "";
        return;
      }

      setSelectedImage(file);
      toast.success("Image uploaded successfully. Now click on Resubmit.");
    }
  };

  const handleResubmit = async () => {
    if (!safeDetail.id || !userId || !token) {
      toast.error("Missing required information to resubmit.");
      return;
    }

    setIsResubmitting(true);

    try {
      const formData = new FormData();

      // Add the image file if selected
      if (selectedImage) {
        formData.append("uploadImage", selectedImage);
      }

      // Add optional fields from the detail (can be empty, API will use existing values)
      if (safeDetail.doctorName) {
        formData.append("drName", safeDetail.doctorName);
      }
      if (safeDetail.speciality) {
        formData.append("speciality", safeDetail.speciality);
      }
      if (safeDetail.phone) {
        formData.append("mobNo", safeDetail.phone);
      }
      if (safeDetail.scCode) {
        formData.append("scCode", safeDetail.scCode);
      }
      if (safeDetail.brandName) {
        formData.append("brandName", safeDetail.brandName);
      }
      if (safeDetail.noRxns) {
        formData.append("noRxns", safeDetail.noRxns);
      }
      if (safeDetail.rxnDuration) {
        formData.append("rxnDuration", safeDetail.rxnDuration);
      }
      if (safeDetail.date) {
        const dateOnly = (() => {
          const parsed = new Date(safeDetail.date);
          if (Number.isNaN(parsed.getTime())) {
            return null;
          }
          return parsed.toISOString().slice(0, 10);
        })();
        if (dateOnly) {
          formData.append("dateOfUpload", dateOnly);
        }
      }

      const response = await axios.put(
        `${BASE_URL}/api/mr/${userId}/uploads/${safeDetail.id}/resubmit`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            // Don't set Content-Type - let axios set it automatically with boundary for FormData
          },
        }
      );

      if (response.data.success) {
        toast.success(
          response.data.message || "Upload resubmitted successfully."
        );
        setSelectedImage(null);

        // Clear the file input
        const fileInput = document.getElementById(
          `image-input-${safeDetail.id}`
        );
        if (fileInput) {
          fileInput.value = "";
        }

        // Call success callback after a short delay
        setTimeout(() => {
          if (onResubmitSuccess) {
            onResubmitSuccess();
          }
        }, 1500);
      } else {
        toast.error(
          response.data.message || "Failed to resubmit prescription."
        );
      }
    } catch (error) {
      console.error("Error resubmitting prescription:", error);
      toast.error(
        error.response?.data?.message ||
          error.message ||
          "Failed to resubmit prescription."
      );
    } finally {
      setIsResubmitting(false);
    }
  };

  const { time: fallbackTime } = getDateParts(safeDetail.date);
  const formattedDate = formatDetailDate(safeDetail.date);
  const formattedTime = safeDetail.time ?? fallbackTime ?? "—";

  // Find matching activity type based on upload type
  const uploadType = safeDetail.type?.toLowerCase() ?? "";
  const activityType = activityTypes.find(
    (at) => at.typeName?.toLowerCase() === uploadType
  );

  // Get activity-specific fields
  const activityFields = activityType?.activitySpecificFields || [];

  // Fields to skip (common fields shown separately or handled specially)
  // Note: 'status' is NOT skipped - if it's a user-defined field in activity type,
  // it will be shown in the body. The header shows the database approval status.
  const skipFields = new Set([
    "drName", // Shown separately as "Dr Name"
    "scCode", // Shown separately as "SC Code"
    "speciality", // Shown separately as "Speciality"
    "mobNo", // Shown separately as "Mobile No"
    "rxnDuration", // Shown separately if available
    "brandName", // Shown with special label "Brand Name"
    "campName", // Shown with special label "Camp Name"
    "brandId", // Internal ID, not displayed
    "campId", // Internal ID, not displayed
  ]);

  // Get the user-defined status field value from activitySpecificDetails
  // This is different from the database approval status shown in the header
  const getUserDefinedStatus = () => {
    // Check if status is a user-defined field in the activity type
    const hasStatusField = activityFields.some(
      (field) => field.fieldName === "status"
    );
    if (hasStatusField) {
      // First try to get from userDefinedStatus (stored separately in normalizeDetail)
      if (
        safeDetail.userDefinedStatus !== undefined &&
        safeDetail.userDefinedStatus !== null &&
        safeDetail.userDefinedStatus !== ""
      ) {
        return safeDetail.userDefinedStatus;
      }
      // Fallback: get from activitySpecificDetails directly
      let activityDetails = safeDetail.activitySpecificDetails;
      // Parse if it's a string
      if (typeof activityDetails === "string") {
        try {
          activityDetails = JSON.parse(activityDetails);
        } catch (e) {
          console.error("Error parsing activitySpecificDetails:", e);
          return null;
        }
      }
      if (
        activityDetails &&
        typeof activityDetails === "object" &&
        activityDetails.status
      ) {
        return activityDetails.status;
      }
    }
    return null;
  };

  const userDefinedStatus = getUserDefinedStatus();

  // Helper to format field label
  const formatFieldLabel = (fieldName) => {
    return fieldName
      .replace(/([A-Z])/g, " $1")
      .replace(/^./, (str) => str.toUpperCase())
      .trim();
  };

  // Helper to get field value
  const getFieldValue = (fieldName) => {
    const value = safeDetail[fieldName];
    if (value === null || value === undefined || value === "") return "—";
    return value;
  };

  return (
    <div className="rounded-2xl bg-gradient-to-l from-[#6362c5] via-[#998cff] to-[#6649ff] p-4 text-xs text-slate-700 shadow-sm sm:text-sm">
      <div className="flex items-center justify-between rounded-xl bg-pink-100 px-3 py-2">
        <span className="text-[12px] font-semibold text-black capitalize">
          Approval Status
        </span>
        <span
          className={`inline-flex min-w-[84px] items-center justify-center rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wide ${statusClasses}`}
        >
          {statusLabel}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
        <InfoBlock
          label="Type"
          value={
            safeDetail.type
              ? String(safeDetail.type).toLowerCase() === "pob"
                ? "POB"
                : String(safeDetail.type).charAt(0).toUpperCase() +
                  String(safeDetail.type).slice(1)
              : "—"
          }
        />
        {/* Only show Reason field for rejected uploads */}
        {statusLower === "rejected" && (
          <InfoBlock
            label="Reason"
            value={safeDetail.reason ?? safeDetail.rejectionReason ?? "—"}
            valueClassName="text-white font-semibold"
            showModalOnTruncate={true}
          />
        )}
        {safeDetail.approverId && safeDetail.approverId !== "—" && (
          <InfoBlock
            label={statusLower === "approved" ? "Approved By" : "Rejected By"}
            value={`${
              safeDetail.approverRole
                ? safeDetail.approverRole.toUpperCase()
                : ""
            }${safeDetail.approverRole && safeDetail.approverId ? " (" : ""}${
              safeDetail.approverId || ""
            }${safeDetail.approverRole && safeDetail.approverId ? ")" : ""}`}
            valueClassName="text-white font-semibold"
          />
        )}
        <InfoBlock label="Upload Date" value={formattedDate} />
        <InfoBlock
          label="Review Date"
          value={
            safeDetail.reviewDate &&
            safeDetail.reviewDate !== null &&
            safeDetail.reviewDate !== ""
              ? formatDetailDate(safeDetail.reviewDate)
              : "—"
          }
        />

        {/* Dynamically render activity-specific fields */}
        {activityFields
          .filter((field) => !skipFields.has(field.fieldName))
          .map((field) => {
            const fieldName = field.fieldName;
            const label = formatFieldLabel(fieldName);

            // Special handling for status field: use user-defined value from activitySpecificDetails
            // This is different from the database approval status shown in the header
            let value;
            if (fieldName === "status") {
              // Get the user-defined status from activitySpecificDetails
              value = userDefinedStatus || "—";
            } else {
              value = getFieldValue(fieldName);
            }

            // Special handling for brandName/campName - show as "Brand Name" or "Camp Name"
            if (fieldName === "brandName" || fieldName === "campName") {
              const displayLabel =
                fieldName === "brandName" ? "Brand Name" : "Camp Name";
              return (
                <InfoBlock key={fieldName} label={displayLabel} value={value} />
              );
            }

            return <InfoBlock key={fieldName} label={label} value={value} />;
          })}

        <InfoBlock label="Speciality" value={safeDetail.speciality} />
        <InfoBlock label="Dr Name" value={safeDetail.doctorName} />
        <InfoBlock label="Mobile No" value={safeDetail.phone} />
        <InfoBlock label="SC Code" value={safeDetail.scCode} />
        <InfoBlock label="MR ID" value={safeDetail.mrId} />
        <InfoBlock label="HQ" value={safeDetail.mrHq} />
        <InfoBlock label="Zone" value={safeDetail.mrZone} />
        <InfoBlock label="Region" value={safeDetail.mrRegion} />

        {safeDetail.type === "prescription" && (
          <>
            <InfoBlock label="Brand Name" value={safeDetail.brandName} />
            <InfoBlock label="No. Rxns" value={safeDetail.noRxns} />
            <InfoBlock label="Rxn Duration" value={safeDetail.rxnDuration} />
            <InfoBlock label="Score" value={safeDetail.brandPoints} />
          </>
        )}

        {safeDetail.type === "pob" && (
          <>
            <InfoBlock label="Brand Name" value={safeDetail.brandName} />
            <InfoBlock label="Score" value={safeDetail.brandPoints} />
            <InfoBlock label="Count Type" value={safeDetail.countType} />
            <InfoBlock label="Unit Factor" value={safeDetail.unitFactor} />
            <InfoBlock label="Value Factor" value={safeDetail.valueFactor} />
            <InfoBlock label="Rxn Duration" value={safeDetail.rxnDuration} />
            <InfoBlock label="No. of Units" value={safeDetail.noOfUnits} />
            <InfoBlock label="All Value" value={safeDetail.allValue} />
            <InfoBlock label="Chemist Name" value={safeDetail.chemistName} />
          </>
        )}

        {safeDetail.type === "camp" && (
          <>
            <InfoBlock label="Camp Name" value={safeDetail.campName} />
            <InfoBlock label="No. of Camps" value={safeDetail.noOfCamps} />
            <InfoBlock label="Score" value={safeDetail.campPoints} />
            <InfoBlock
              label="Camp Default Factor"
              value={safeDetail.campDefaultFactor}
            />
          </>
        )}

        <InfoBlock label="Total Score" value={safeDetail.totalPoints} />
        {/* Show facevalue calculation for prescriptions */}
        {safeDetail.type === "prescription" &&
          safeDetail.brandPoints &&
          safeDetail.brandPoints !== "—" &&
          safeDetail.brandPoints !== null &&
          Number(safeDetail.brandPoints) !== 0 &&
          safeDetail.noRxns &&
          safeDetail.noRxns !== "—" &&
          safeDetail.noRxns !== null &&
          Number(safeDetail.noRxns) > 0 && (() => {
            const calculatedFacevalue = Number(safeDetail.brandPoints) * Number(safeDetail.noRxns);
            const isApproved = statusLower === "approved";
            return (
//               <div className="col-span-2 mt-0 p-1 rounded-xl bg-gradient-to-r from-yellow-400/30 via-orange-400/30 to-yellow-400/30 border-2 border-yellow-300/70 shadow-xl">
//   <p className="text-[12px] font-bold text-white text-center leading-tight drop-shadow-lg">
//     {isApproved
//       ? `Approved dice with face value ${calculatedFacevalue}/${calculatedFacevalue}`
//       : `Requested for dice with face value ${calculatedFacevalue}`}
//   </p>
// </div>
<div className="col-span-2 mt-0 p-1 rounded-xl 
  bg-gradient-to-r 
  from-[#6600cc]/30 via-[#9966ff]/30 to-[#6633ff]/30 
  border-2 border-[#ffffff]/60
 shadow-xl"
>
  <p className="text-[12px] font-bold text-white text-center leading-tight drop-shadow-lg">
    {isApproved
      ? `Approved dice with face value ${calculatedFacevalue}/${calculatedFacevalue}`
      : `Requested for dice with face value ${calculatedFacevalue}`}
  </p>
</div>


            );
          })()}

      </div>

      {/* Edit Image and Resubmit Buttons - Only show for rejected uploads */}
      {statusLower === "rejected" && (
        <div className="mt-4 flex items-center justify-between ">
          <div className="flex items-center  text-[11px] font-semibold text-white capitalize rounded-full border border-primary/30 bg-primary/5 px-2 py-1  text-primary transition">
            Proof
            {safeDetail.id ? (
              <a
                href={`${BASE_URL}/api/mr/${userId}/uploads/${safeDetail.id}/download`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-centerounded-full border-primary/30 bg-primary/5 px-1 py-1 text-[11px] font-medium text-primary transition hover:bg-primary/10"
              >
                <IoMdDownload className="h-3.5 w-3.5" />
              </a>
            ) : (
              <span className="text-slate-500">—</span>
            )}
          </div>

          <label
            htmlFor={`image-input-${safeDetail.id}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-primary/10 cursor-pointer"
          >
            <FaEdit className="h-3.5 w-3.5" />
            Edit Proof
          </label>
          <input
            type="file"
            id={`image-input-${safeDetail.id}`}
            accept="image/jpeg,image/jpg"
            onChange={handleImageSelect}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleResubmit}
            disabled={isResubmitting}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isResubmitting ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-600 border-r-transparent" />
                Resubmitting...
              </>
            ) : (
              <>
                <MdReplay className="h-3.5 w-3.5" />
                Resubmit
              </>
            )}
          </button>
        </div>
      )}
      
      {/* Download button for approved uploads */}
      {statusLower === "approved" && (
        <div className="mt-4 flex items-center justify-start">
          <div className="flex items-center text-[11px] font-semibold text-white capitalize rounded-full border border-primary/30 bg-primary/5 px-2 py-1 text-primary transition">
            Proof
            {safeDetail.id ? (
              <a
                href={`${BASE_URL}/api/mr/${userId}/uploads/${safeDetail.id}/download`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-full border-primary/30 bg-primary/5 px-1 py-1 text-[11px] font-medium text-primary transition hover:bg-primary/10"
              >
                <IoMdDownload className="h-3.5 w-3.5" />
              </a>
            ) : (
              <span className="text-slate-500">—</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const InfoBlock = ({
  label,
  value,
  valueClassName = "text-white",
  showModalOnTruncate = false,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const textRef = useRef(null);

  const toTitleCase = (str) => {
    if (!str || typeof str !== "string") return str;
    return str
      .toLowerCase()
      .split(/\s+/)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  const displayValue =
    value != null && String(value).trim() !== ""
      ? toTitleCase(String(value))
      : "—";

  // Check if text is truncated
  useEffect(() => {
    if (showModalOnTruncate && textRef.current && displayValue !== "—") {
      // Use a small delay to ensure the element is rendered
      const checkTruncation = () => {
        const element = textRef.current;
        if (element) {
          // Check if text is truncated (scrollWidth > clientWidth)
          // Also check if the text length is long enough to potentially be truncated
          const isTextLong = displayValue.length > 20; // Reasonable threshold
          const isVisuallyTruncated = element.scrollWidth > element.clientWidth;
          setIsTruncated(isTextLong && isVisuallyTruncated);
        }
      };

      // Check immediately and after a short delay to handle rendering
      checkTruncation();
      const timeoutId = setTimeout(checkTruncation, 100);

      return () => clearTimeout(timeoutId);
    } else {
      setIsTruncated(false);
    }
  }, [displayValue, showModalOnTruncate]);

  const handleViewFull = (e) => {
    e.stopPropagation();
    setIsModalOpen(true);
  };

  return (
    <>
      <div className="flex flex-col truncate">
        <span className="text-[10px] font-semibold text-[#ffccff] ">
          {toTitleCase(label)}
        </span>
        <div className="mt-0.5 flex items-center gap-1">
          <span
            ref={textRef}
            className={`truncate text-[12px] font-medium sm:text-sm ${valueClassName}`}
          >
            {displayValue}
          </span>
          {showModalOnTruncate && isTruncated && displayValue !== "—" && (
            <button
              type="button"
              onClick={handleViewFull}
              className="flex-shrink-0 text-[10px] font-semibold text-primary hover:text-primary/80 underline"
            >
              View
            </button>
          )}
        </div>
      </div>

      {isModalOpen && (
        <ReasonModal
          label={label}
          value={displayValue}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </>
  );
};

const ReasonModal = ({ label, value, onClose }) => {
  useEffect(() => {
    // Prevent body scroll when modal is open
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900 capitalize">
            {label}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            aria-label="Close modal"
          >
            <IoClose className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">
            {value}
          </p>
        </div>
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/20"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
