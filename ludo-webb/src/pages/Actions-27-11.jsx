import { Fragment, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { FaPlusCircle } from "react-icons/fa";
import { IoMdDownload } from "react-icons/io";


const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";
const getTodayISO = () => new Date().toISOString().slice(0, 10);

const Actions = () => {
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

  const [flmPrescriptions, setFlmPrescriptions] = useState([]);
  const [loadingFlmPrescriptions, setLoadingFlmPrescriptions] = useState(false);
  const [prescriptionDetails, setPrescriptionDetails] = useState({});
  const [loadingDetails, setLoadingDetails] = useState({});
  const [expandedPrescriptionId, setExpandedPrescriptionId] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [submittingAction, setSubmittingAction] = useState(false);
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [useTodayFilter, setUseTodayFilter] = useState(true);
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
        const { data } = await axios.get(`${BASE_URL}/api/mr/activity-types?isActive=true`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const extracted = data?.data?.activityTypes || data?.activityTypes || [];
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
    if (!user?.id || role !== "flm" || !token) {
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
            type:
              item.type ??
              item.uploadType ??
              "—",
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

    const fetchFlmPrescriptions = async () => {
      try {
        setLoadingFlmPrescriptions(true);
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
        const endpoint = `${BASE_URL}/api/flm/${user.id}/uploads/pending${
          urlParams ? `?${urlParams}` : ""
        }`;
        const { data } = await axios.get(endpoint, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const list = extractList(data);
          setFlmPrescriptions(normalizeList(list));
        }
      } catch (error) {
        console.error("Failed to fetch FLM uploads:", error);
        if (!cancelled) {
          toast.error("Unable to load uploads.");
          setFlmPrescriptions([]);
        }
      } finally {
        if (!cancelled) setLoadingFlmPrescriptions(false);
      }
    };

    fetchFlmPrescriptions();

    return () => {
      cancelled = true;
    };
  }, [role, token, user, selectedDate, useTodayFilter, selectedType]);

const normalizeDetail = (payload, fallbackId) => {
  if (!payload || typeof payload !== "object") return null;
  if (payload.prescription) return normalizeDetail(payload.prescription, fallbackId);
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
      activityDetails = typeof payload.activitySpecificDetails === 'string' 
        ? JSON.parse(payload.activitySpecificDetails) 
        : payload.activitySpecificDetails;
    } catch (error) {
      console.error("Error parsing activitySpecificDetails:", error);
      activityDetails = {};
    }
  }

  // Helper function to get value with fallbacks
  const getValue = (primary, ...fallbacks) => {
    if (primary !== null && primary !== undefined && primary !== "") return primary;
    for (const fallback of fallbacks) {
      if (fallback !== null && fallback !== undefined && fallback !== "") return fallback;
    }
    return "—";
  };

  // Build base normalized object with common fields
  // Note: Backend already flattens activitySpecificDetails to top level, so payload.fieldName should work
  const normalized = {
    id: id ? String(id) : undefined,
    mrId: getValue(payload.mrId, payload.mr?.id, payload.mr?.code),
    mrName: getValue(payload.mrName, payload.mr?.name, payload.mr?.fullName, payload.userName),
    mrZone: getValue(payload.mrZone, payload.zone, payload.mr?.zone),
    mrRegion: getValue(payload.mrRegion, payload.region, payload.mr?.region),
    mrHq: getValue(payload.mrHq, payload.hq, payload.headquarter, payload.headquarters, payload.mr?.hq),
    doctorName: getValue(payload.drName, payload.doctorName, payload.doctor?.name, payload.doctor, activityDetails.drName),
    type: getValue(payload.type, payload.uploadType),
    brandName: getValue(payload.brandName, payload.brand, payload.productName, payload.brand?.name, activityDetails.brandName),
    campName: getValue(payload.campName, payload.camp?.name, activityDetails.campName),
    speciality: getValue(payload.speciality, payload.specialty, activityDetails.speciality),
    phone: getValue(payload.mobNo, payload.phone, payload.contact, activityDetails.mobNo),
    status: getValue(payload.status, payload.currentStatus), // Database approval status (for header)
    // User-defined status field (if exists) will be in activitySpecificDetails and flattened separately
    reason: getValue(payload.reason, payload.rejectionReason, activityDetails.reason),
    brandPoints: getValue(payload.brandPoints, payload.score),
    campPoints: getValue(payload.campPoints),
    campDefaultFactor: getValue(payload.campDefaultFactor, payload.camp?.defaultFactor, activityDetails.campDefaultFactor),
    unitFactor: getValue(payload.unitFactor),
    valueFactor: getValue(payload.valueFactor),
    countType: getValue(payload.countType, payload.brand?.countType),
    totalPoints: getValue(payload.totalPoints, payload.totalScore, payload.points),
    rxnDuration: getValue(payload.rxnDuration, payload.defaultRxnDuration, payload.duration, activityDetails.rxnDuration),
    noRxns: getValue(payload.noRxns, payload.rxns, payload.count, activityDetails.noRxns),
    noOfUnits: getValue(payload.noOfUnits, activityDetails.noOfUnits),
    allValue: getValue(payload.allValue, activityDetails.allValue),
    noOfCamps: getValue(payload.noOfCamps, activityDetails.noOfCamps),
    chemistName: getValue(payload.chemistName, activityDetails.chemistName),
    scCode: getValue(payload.scCode, payload.customerCode, activityDetails.scCode),
    date: payload.dateOfUpload ?? payload.date ?? payload.createdAt ?? null,
    time: payload.timeOfUpload ?? payload.time ?? null,
    proofUrl: payload.uploadImage ?? payload.prescriptionImage ?? payload.imageUrl ?? "",
    defaultRxnDuration: getValue(payload.defaultRxnDuration, activityDetails.defaultRxnDuration, activityDetails.rxnDuration),
    defaultFactor: getValue(payload.defaultFactor, activityDetails.campDefaultFactor, activityDetails.defaultFactor),
    // Store activitySpecificDetails for direct access to user-defined fields
    activitySpecificDetails: activityDetails,
  };

  // Add all other fields from activitySpecificDetails dynamically
  // This ensures all dynamic fields (like dropdown values, custom fields) are available
  // Backend already flattens these, but we add them here as fallback and for any new fields
  if (activityDetails && typeof activityDetails === 'object') {
    Object.keys(activityDetails).forEach(key => {
      // Skip fields that are already handled above or are internal IDs
      // Note: 'status' is allowed here if it's a user-defined field - it won't override
      // the database status because we set that above and it's already in normalized
      const skipKeys = ['brandId', 'campId', 'brandName', 'campName', 'drName', 'scCode', 'speciality', 'mobNo', 
                        'rxnDuration', 'campDefaultFactor', 'defaultFactor', 'defaultRxnDuration', 
                        'reason']; // Don't override reason from database, but allow user-defined status
      if (!skipKeys.includes(key)) {
        // For 'status', store it separately as userDefinedStatus to avoid conflict with database status
        // For other fields, add if not already set or if the existing value is "—"
        if (key === 'status') {
          // Store user-defined status separately for easy access
          const value = activityDetails[key];
          normalized.userDefinedStatus = value !== null && value !== undefined && value !== "" ? value : null;
          // Also add to normalized with a check to not override database status
          if (normalized.status === undefined || normalized.status === "—") {
            normalized[key] = normalized.userDefinedStatus || "—";
          }
        } else {
          if (normalized[key] === undefined || normalized[key] === "—") {
            const value = activityDetails[key];
            normalized[key] = value !== null && value !== undefined && value !== "" ? value : "—";
          }
        }
      }
    });
  }

  // Also add any top-level fields from payload that might be dynamic fields
  // This catches fields that backend flattened but we haven't explicitly handled
  Object.keys(payload).forEach(key => {
    // Skip known fields and internal fields
    const knownFields = ['id', 'mrId', 'mrName', 'mrZone', 'mrRegion', 'mrHq', 'doctorName', 'type', 
                        'brandName', 'campName', 'speciality', 'phone', 'status', 'reason', 'brandPoints',
                        'campPoints', 'campDefaultFactor', 'unitFactor', 'valueFactor', 'countType', 
                        'totalPoints', 'rxnDuration', 'noRxns', 'noOfUnits', 'allValue', 'noOfCamps',
                        'chemistName', 'scCode', 'dateOfUpload', 'timeOfUpload', 'uploadImage', 
                        'prescriptionImage', 'imageUrl', 'defaultRxnDuration', 'defaultFactor',
                        'activitySpecificDetails', 'mr', 'brand', 'camp', 'doctor', 'uploadType',
                        'currentStatus', 'rxns', 'count', 'customerCode', 'score', 'totalScore',
                        'points', 'duration', 'date', 'time', 'createdAt', 'prescriptionId', '_id', 
                        'requestId', 'zone', 'region', 'hq', 'headquarter', 'headquarters', 
                        'specialty', 'contact', 'productName', 'rejectionReason'];
    
    if (!knownFields.includes(key) && normalized[key] === undefined) {
      const value = payload[key];
      // Only add if it's a primitive value (string, number, boolean)
      if (value !== null && value !== undefined && 
          (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')) {
        normalized[key] = value === "" ? "—" : value;
      }
    }
  });

  return normalized;
};

  const handleFetchPrescriptionDetail = async (prescriptionId) => {
    if (!prescriptionId || !user?.id || role !== "flm") {
      return;
    }

    setLoadingDetails((prev) => ({ ...prev, [prescriptionId]: true }));

    try {
      const { data } = await axios.get(
        `${BASE_URL}/api/flm/${user.id}/uploads/${prescriptionId}`,
        {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        }
      );

      // Extract the actual data from the API response
      const uploadData = data?.data || data;
      const detail = normalizeDetail(uploadData, prescriptionId);
      if (!detail) throw new Error("Invalid upload response.");

      setPrescriptionDetails((prev) => ({
        ...prev,
        [prescriptionId]: detail,
      }));
    } catch (error) {
      console.error(`Failed to fetch upload ${prescriptionId}:`, error);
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

  const closeActionModal = () => {
    setPendingAction(null);
    setRejectReason("");
    setSubmittingAction(false);
  };

  const handleApproveClick = (prescriptionId) => {
    setPendingAction({ type: "approve", prescriptionId });
  };

  const handleRejectClick = (prescriptionId) => {
    setRejectReason("");
    setPendingAction({ type: "reject", prescriptionId });
  };

  const handleSubmitAction = async () => {
    if (!pendingAction || !user?.id || !token) return;

    const { type, prescriptionId } = pendingAction;
    if (!prescriptionId) return;

    if (type === "reject" && !rejectReason.trim()) {
      toast.error("Please provide a reason for rejection.");
      return;
    }

    try {
      setSubmittingAction(true);
      const payload =
        type === "approve"
          ? { action: "approve" }
          : { action: "reject", rejectionReason: rejectReason.trim() }; // Backend still expects rejectionReason in request body

      const { data } = await axios.post(
        `${BASE_URL}/api/flm/${user.id}/uploads/${prescriptionId}/review`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      toast.success(
        type === "approve"
          ? "Upload approved successfully."
          : "Upload rejected."
      );

      setExpandedPrescriptionId((prev) =>
        prev === prescriptionId ? null : prev
      );

      // Update prescription details from backend response
      // Note: Backend doesn't return attempts in rejection response, so we preserve existing value
      // Backend doesn't increment attempts on rejection - it only increments when MR resubmits
      if (data) {
        // Extract the actual data from the API response
        const uploadData = data?.data || data;
        const updatedDetail = normalizeDetail(uploadData, prescriptionId);
        if (updatedDetail) {
          setPrescriptionDetails((prev) => ({
            ...prev,
            [prescriptionId]: updatedDetail,
          }));
        }
      }
      
      // Update the list with status change, but preserve attempts value
      // For rejections: attempts stays the same (0 for first rejection, 1 for resubmission rejection)
      // For approvals: attempts stays the same
      setFlmPrescriptions((prev) =>
        prev.map((item) =>
          item.id === prescriptionId
            ? {
                ...item,
                status: type === "approve" ? "approved" : "rejected",
                // IMPORTANT: Don't change attempts on rejection/approval
                // attempts only changes when MR resubmits (handled by resubmitUploads API)
                // First rejection: attempts = 0 (orange), resubmission rejection: attempts = 1 (red)
                attempts: item.attempts ?? 0,
              }
            : item
        )
      );
      
      // Update prescription details if not already updated
      if (!data) {
        setPrescriptionDetails((prev) => ({
          ...prev,
          [prescriptionId]: {
            ...(prev[prescriptionId] ?? {}),
            status: type === "approve" ? "approved" : "rejected",
          },
        }));
      }
    } catch (error) {
      console.error("Failed to submit prescription action:", error);
      toast.error("Unable to process the request. Please try again.");
    } finally {
      closeActionModal();
    }
  };

  const getDateParts = (value) => {
    if (!value) return { date: "—", time: "—" };
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return { date: "—", time: "—" };
    return {
      date: parsed.toLocaleDateString(),
      time: parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
  };

  if (!user?.id) {
    return (
      <div className="min-h-screen bg-background p-4 pb-20">
        <h1 className="text-3xl font-bold text-foreground">Actions</h1>
        <p className="mt-4 text-muted-foreground">
          Please sign in to view prescriptions pending approval.
        </p>
      </div>
    );
  }

  if (role !== "flm") {
    return (
      <div className="min-h-screen bg-background p-4 pb-20">
        <h1 className="text-3xl font-bold text-foreground">Actions</h1>
        <p className="mt-4 text-muted-foreground">
          This area is reserved for FLM users. Head over to the{" "}
          <Link to="/upload" className="text-primary underline">
            Upload
          </Link>{" "}
          page to submit prescriptions.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-3 pb-20 text-slate-900">
      <div className="max-w-6xl mx-auto">
        <div className="rounded-xl border border-slate-200 bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 text-slate-700 shadow-inner shadow-indigo-200 px-3 py-2.5 shadow-sm backdrop-blur">
          {/* <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
            Ludo Ops Desk
          </p> */}
          <h1 className="text-lg font-semibold sm:text-xl text-slate-900">
            All Uploads
          </h1>
          {/* <p className="mt-2 text-sm text-slate-500">
            Approve or reject the latest uploads from your team. No extra scrolling needed—everything fits your screen.
          </p> */}
        </div>

        <section className="mt-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="relative flex items-center justify-end gap-2 border-b border-slate-200 px-3 py-2">
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-sm transition hover:border-primary hover:text-primary focus:border-primary focus:outline-none"
              >
                <option value="">All Types</option>
                {activityTypes
                  .filter((at) => at.isActive !== false)
                  .map((at) => (
                    <option key={at.id} value={at.typeName}>
                      {at.typeName.charAt(0).toUpperCase() + at.typeName.slice(1)}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => setIsDatePickerOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-left text-[11px] font-semibold text-slate-600 shadow-sm transition hover:border-primary hover:text-primary"
              >
                <span className="text-[10px] uppercase tracking-wide text-slate-400">
                  Date
                </span>
                <span className="text-[12px] font-semibold text-slate-900">
                  {useTodayFilter
                    ? `${formatFilterDateLabel(selectedDate)} (Today)`
                    : formatFilterDateLabel(selectedDate)}
                </span>
              </button>
              {loadingFlmPrescriptions && (
                <span className="ml-3 text-[11px] text-slate-400">Loading...</span>
              )}
              {isDatePickerOpen && (
                <div className="absolute right-3 top-full z-20 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-3 text-[11px] text-slate-700 shadow-lg">
                  <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Pick A Date
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={handleDateChange}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-[12px] text-slate-800 outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={handleResetToToday}
                    className="mt-2 w-full rounded-full border border-primary/40 bg-primary/5 px-3 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary/10"
                  >
                    Reset To Today
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full table-auto divide-y divide-slate-200 text-[11px] leading-tight text-slate-800 sm:text-sm">
                <thead className="bg-gradient-to-r from-sky-100 via-indigo-100 to-purple-100 text-slate-700 shadow-inner shadow-indigo-100 text-left uppercase tracking-wide text-slate-500 text-[10px] sm:text-xs">
                <tr>
                  <th className="px-2 py-2 font-semibold sm:px-3 sm:py-3">
                    MR Name
                  </th>
                  <th className="px-2 py-2 font-semibold sm:px-3 sm:py-3">
                    Type
                  </th>
                  <th className="px-2 py-2 font-semibold sm:px-3 sm:py-3">
                    Points
                  </th>
                  <th className="px-2 py-2 font-semibold sm:px-3 sm:py-3">
                    Date
                  </th>
                  <th className="px-2 py-2 font-semibold sm:px-3 sm:py-3">
                    Time
                  </th>
                  <th aria-hidden className="px-2 py-2 sm:px-3 sm:py-3 text-center">
                    &nbsp;
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loadingFlmPrescriptions ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-slate-400"
                    >
                      Fetching uploads...
                    </td>
                  </tr>
                ) : flmPrescriptions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-slate-400"
                    >
                      {selectedType || useTodayFilter || selectedDate
                        ? "No data available for the selected filters."
                        : "No uploads found."}
                    </td>
                  </tr>
                ) : (
                  flmPrescriptions.map((prescription, index) => {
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
                      prescription?.mrName && String(prescription.mrName).trim()
                        ? prescription.mrName
                        : "—";
                        // const displayType =
                        // prescription?.type && String(prescription.type).trim()
                        //   ? String(prescription.type).charAt(0).toUpperCase() + String(prescription.type).slice(1)
                        //   : "—";
                    const getTypeLabel = (type) => {
                      if (!type || !String(type).trim()) return "—";
                      const normalizedType = String(type).toLowerCase();
                      if (normalizedType === "prescription") return "Rxn";
                      if (normalizedType === "pob") return "POB";
                      if (normalizedType === "camp") return "Camp";
                      return String(type).charAt(0).toUpperCase() + String(type).slice(1);
                    };
                    const displayType = getTypeLabel(prescription?.type);
                    const displayPoints =
                      prescription?.points ?? prescription?.score ?? "—";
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
                      if (!value || typeof value !== "string") return null;
                      const trimmed = value.trim();
                      if (!trimmed) return null;
                      if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
                        return trimmed.slice(0, 5);
                      }
                      return trimmed;
                    };
                    const displayDate = formatDate(
                      rawDate ?? prescription?.createdAt ?? null
                    );
                    const displayTime = formatTime(rawTime) ?? "—";

                    // Determine row color based on status and attempts
                    const status = prescription?.status?.toLowerCase() ?? "";
                    const attempts = Number(prescription?.attempts) ?? 0;
                    const isRejected = status === "rejected";
                    const isResubmitted = attempts > 0;
                    const rowBgColor = isRejected && attempts === 0 
                      ? "bg-orange-200 hover:bg-orange-300" 
                      : isRejected && attempts === 1 
                      ? "bg-red-200 hover:bg-red-300" 
                      : "hover:bg-slate-100/80";

                    return (
                      <Fragment
                        key={prescription?.id ?? `prescription-${index}`}
                      >
                        <tr className={`transition-colors ${rowBgColor}`}>
                          <td className="px-2 py-1.5 text-slate-900 sm:px-3 sm:py-2.5">
                            <span className="block break-words text-[12px] font-medium sm:text-sm">
                              {displayMrName}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-slate-700 sm:px-3 sm:py-2.5">
                            <span className="block break-words text-[12px] sm:text-sm">
                              {displayType}
                              {isResubmitted && (
                                <span className="ml-1.5 inline-flex items-center rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] font-semibold text-blue-700 leading-none">
                                  ↻
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-center text-slate-900 sm:px-3 sm:py-2.5">
                            <span className="inline-block rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-900 sm:px-3 sm:py-1 sm:text-sm">
                              {displayPoints}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-slate-700 sm:px-3 sm:py-2.5">
                            <span className="block whitespace-nowrap text-[12px] sm:text-sm">
                              {displayDate}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-slate-700 sm:px-3 sm:py-2.5">
                            <span className="block whitespace-nowrap text-[12px] sm:text-sm">
                              {displayTime}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-center sm:px-3 sm:py-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (prescription?.id) {
                                  handleTogglePrescription(prescription.id);
                                }
                              }}
                              disabled={isLoadingDetail || !prescription?.id}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-primary transition hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-60 sm:h-8 sm:w-8"
                              aria-label="View prescription details"
                            >
                              {isLoadingDetail ? (
                                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-r-transparent sm:h-4 sm:w-4" />
                              ) : (
                                <FaPlusCircle
                                  className={`h-4 w-4 transition-transform sm:h-5 sm:w-5 ${
                                    isExpanded ? "rotate-45" : ""
                                  }`}
                                />
                              )}
                            </button>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50">
                            <td colSpan={6} className="px-3 py-3 sm:px-5 sm:py-4">
                              {isLoadingDetail && !detail ? (
                                <p className="text-sm text-slate-500">
                                  Loading upload details...
                                </p>
                              ) : detail ? (
                                <PrescriptionDetailCard
                                  detail={detail}
                                  getDateParts={getDateParts}
                                  userId={user.id}
                                  activityTypes={activityTypes}
                                  onApprove={() => {
                                    if (prescription?.id) {
                                      handleApproveClick(prescription.id);
                                    }
                                  }}
                                  onReject={() => {
                                    if (prescription?.id) {
                                      handleRejectClick(prescription.id);
                                    }
                                  }}
                                  actionLoading={
                                    submittingAction &&
                                    pendingAction?.prescriptionId ===
                                      prescription?.id
                                  }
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
      {pendingAction && (
        <ActionModal
          type={pendingAction.type}
          onClose={closeActionModal}
          onConfirm={handleSubmitAction}
          submitting={submittingAction}
          rejectReason={rejectReason}
          onRejectReasonChange={setRejectReason}
        />
      )}
    </div>
  );
};

export default Actions;

const PrescriptionDetailCard = ({
  detail,
  getDateParts,
  userId,
  activityTypes = [],
  onApprove,
  onReject,
  actionLoading,
}) => {
  const safeDetail = detail ?? {};
  const statusLower =
    safeDetail.status != null ? String(safeDetail.status).toLowerCase() : "";
  const statusClasses =
    statusLower === "approved"
      ? "border-emerald-200 bg-emerald-50 text-emerald-600"
      : statusLower === "rejected"
      ? "border-rose-200 bg-rose-50 text-rose-600"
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

  const { time: fallbackTime } = getDateParts(safeDetail.date);
  const formattedDate = formatDetailDate(safeDetail.date);
  const formattedTime = safeDetail.time ?? fallbackTime ?? "—";
  const isPending = statusLower === "pending";
  const isApproved = statusLower === "approved";
  // Show reject button for pending (can reject) or approved (can reject auto-approved)
  // Show approve button only for pending (resubmissions)
  const canReject = isPending || isApproved;
  const canApprove = isPending;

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
    "drName",      // Shown separately as "Dr Name"
    "scCode",      // Shown separately as "SC Code"
    "speciality",  // Shown separately as "Speciality"
    "mobNo",       // Shown separately as "Mobile No"
    "rxnDuration", // Shown separately as "Rxn Duration" if available
    "brandName",   // Shown with special label "Brand Name"
    "campName",    // Shown with special label "Camp Name"
    "brandId",     // Internal ID, not displayed
    "campId",      // Internal ID, not displayed
  ]);

  // Get the user-defined status field value from activitySpecificDetails
  // This is different from the database approval status shown in the header
  const getUserDefinedStatus = () => {
    // Check if status is a user-defined field in the activity type
    const hasStatusField = activityFields.some(field => field.fieldName === 'status');
    if (!hasStatusField) {
      return null; // Status is not a user-defined field in this activity type
    }
    
    // First try to get from userDefinedStatus (stored separately in normalizeDetail)
    if (safeDetail.userDefinedStatus !== undefined && safeDetail.userDefinedStatus !== null && safeDetail.userDefinedStatus !== "") {
      return String(safeDetail.userDefinedStatus);
    }
    
    // Fallback: get from activitySpecificDetails directly
    let activityDetails = safeDetail.activitySpecificDetails;
    
    // If activitySpecificDetails is not set, return null
    if (!activityDetails) {
      return null;
    }
    
    // Parse if it's a string
    if (typeof activityDetails === 'string') {
      try {
        activityDetails = JSON.parse(activityDetails);
      } catch (e) {
        console.error("Error parsing activitySpecificDetails:", e);
        return null;
      }
    }
    
    // Check if activityDetails is an object and has status
    if (activityDetails && typeof activityDetails === 'object' && activityDetails.status !== undefined && activityDetails.status !== null && activityDetails.status !== "") {
      return String(activityDetails.status);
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
    <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-700 shadow-sm sm:text-sm">
      {(canReject || canApprove) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canReject && (
            <button
              type="button"
              onClick={onReject}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              ✕ Reject
            </button>
          )}
          {canApprove && (
            <button
              type="button"
              onClick={onApprove}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-600 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {actionLoading ? "Processing..." : "✓ Approve"}
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2">
        <span className="text-[12px] font-semibold text-slate-500 capitalize">
          Approval Status
        </span>
        <span
          className={`inline-flex min-w-[84px] items-center justify-center rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wide ${statusClasses}`}
        >
          {statusLabel}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
        <InfoBlock label="Type" value={safeDetail.type ? String(safeDetail.type).charAt(0).toUpperCase() + String(safeDetail.type).slice(1) : "—"} />
        {safeDetail.reason && safeDetail.reason !== "—" && (
          <InfoBlock 
            label="Reason" 
            value={safeDetail.reason} 
            valueClassName={safeDetail.status === 'rejected' ? 'text-red-600 font-semibold' : safeDetail.status === 'approved' ? 'text-green-600 font-semibold' : ''} 
          />
        )}
        <InfoBlock label="Speciality" value={safeDetail.speciality} />
        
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
              if (userDefinedStatus !== null && userDefinedStatus !== undefined && userDefinedStatus !== "") {
                value = String(userDefinedStatus);
              } else {
                value = "—";
              }
            } else {
              value = getFieldValue(fieldName);
            }
            
            // Special handling for brandName/campName - show as "Brand Name" or "Camp Name"
            if (fieldName === "brandName" || fieldName === "campName") {
              const displayLabel = fieldName === "brandName" ? "Brand Name" : "Camp Name";
              return <InfoBlock key={fieldName} label={displayLabel} value={value} />;
            }
            
            return <InfoBlock key={fieldName} label={label} value={value} />;
          })}
        
        {/* Always show brand points if available (from brand table) */}
        {safeDetail.brandPoints && safeDetail.brandPoints !== "—" && Number(safeDetail.brandPoints) !== 0 && (
          <InfoBlock label="Brand Points" value={safeDetail.brandPoints} />
        )}
        
        {/* Always show camp points if available (from camp table) */}
        {safeDetail.campPoints && safeDetail.campPoints !== "—" && Number(safeDetail.campPoints) !== 0 && (
          <InfoBlock label="Camp Points" value={safeDetail.campPoints} />
        )}
        
        {/* Show unit factor if available (only for POB, not prescriptions) */}
        {uploadType !== "prescription" && safeDetail.unitFactor && safeDetail.unitFactor !== "—" && Number(safeDetail.unitFactor) !== 0 && (
          <InfoBlock label="Unit Factor" value={safeDetail.unitFactor} />
        )}
        
        {/* Show value factor if available (only for POB, not prescriptions) */}
        {uploadType !== "prescription" && safeDetail.valueFactor && safeDetail.valueFactor !== "—" && Number(safeDetail.valueFactor) !== 0 && (
          <InfoBlock label="Value Factor" value={safeDetail.valueFactor} />
        )}
        
        {/* Show Rxn Duration if available (for prescriptions, this is the same as defaultRxnDuration) */}
        {safeDetail.rxnDuration && safeDetail.rxnDuration !== "—" && Number(safeDetail.rxnDuration) !== 0 && (
          <InfoBlock label="Rxn Duration" value={safeDetail.rxnDuration} />
        )}
        
        {/* Show default factor (campDefaultFactor) if campName exists */}
        {safeDetail.campName && safeDetail.campName !== "—" && safeDetail.campDefaultFactor && safeDetail.campDefaultFactor !== "—" && Number(safeDetail.campDefaultFactor) !== 0 && (
          <InfoBlock label="Default Factor" value={safeDetail.campDefaultFactor} />
        )}
        
        {/* Show default factor (defaultFactor) if campName exists and campDefaultFactor is not available */}
        {safeDetail.campName && safeDetail.campName !== "—" && (!safeDetail.campDefaultFactor || safeDetail.campDefaultFactor === "—") && safeDetail.defaultFactor && safeDetail.defaultFactor !== "—" && Number(safeDetail.defaultFactor) !== 0 && (
          <InfoBlock label="Default Factor" value={safeDetail.defaultFactor} />
        )}
        
        <InfoBlock label="Total Score" value={safeDetail.totalPoints} />

        <InfoBlock label="Dr Name" value={safeDetail.doctorName} />
        <InfoBlock label="Mobile No" value={safeDetail.phone} />
        <InfoBlock label="SC Code" value={safeDetail.scCode} />
        <InfoBlock label="MR ID" value={safeDetail.mrId} />
        <InfoBlock label="HQ" value={safeDetail.mrHq} />
        <InfoBlock label="Zone" value={safeDetail.mrZone} />
        <InfoBlock label="Region" value={safeDetail.mrRegion} />
        {/* <InfoBlock label="Upload Date" value={formattedDate} />
        <InfoBlock label="Upload Time" value={formattedTime} /> */}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
          Proof
          {safeDetail.id ? (
            <a
              href={`${BASE_URL}/api/flm/${userId}/uploads/${safeDetail.id}/download`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-[11px] font-medium text-primary transition hover:bg-primary/10"
            >
              <IoMdDownload className="h-3.5 w-3.5" />
              {/* <span>Download</span> */}
            </a>
          ) : (
            <span className="text-slate-500">—</span>
          )}
        </div>
      </div>
    </div>
  );
};

const InfoBlock = ({ label, value }) => (
  <div className="flex flex-col truncate">
    <span className="text-[10px] font-semibold text-slate-500">
      {label}
    </span>
    <span className="mt-0.5 truncate text-[12px] font-medium text-slate-700 sm:text-sm">
      {value != null && String(value).trim() !== "" ? value : "—"}
    </span>
  </div>
);

const ActionModal = ({
  type,
  onClose,
  onConfirm,
  submitting,
  rejectReason,
  onRejectReasonChange,
}) => {
  const isApprove = type === "approve";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 px-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="text-lg font-semibold text-slate-900">
          {isApprove ? "Approve Upload" : "Reject Upload *"}
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          {isApprove
            ? "Are you sure you want to approve this upload?"
            : null}
        </p>

        {!isApprove && (
          <div className="mt-4">
            <textarea
              id="rejection-reason"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              rows={3}
              value={rejectReason}
              onChange={(event) => onRejectReasonChange(event.target.value)}
              placeholder="Enter reason for rejection"
              disabled={submitting}
            />
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex items-center rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting || (!isApprove && !rejectReason.trim())}
            className={`inline-flex items-center rounded-full border px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
              isApprove
                ? "border-emerald-200 bg-emerald-500 text-white hover:bg-emerald-600"
                : "border-rose-200 bg-rose-500 text-white hover:bg-rose-600"
            }`}
          >
            {submitting ? "Submitting..." : "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
};

