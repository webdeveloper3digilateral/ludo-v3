import { Fragment, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { FaPlusCircle } from "react-icons/fa";
import { IoMdDownload } from "react-icons/io";


const BASE_URL = "http://192.168.1.5:4500";

const Actions = () => {
  const user = useMemo(() => {
    try {
      const stored =
        typeof globalThis.window !== "undefined"
          ? globalThis.localStorage.getItem("user")
          : null;
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  }, []);

  const token = useMemo(() => {
    try {
      return typeof globalThis.window !== "undefined"
        ? globalThis.localStorage.getItem("token")
        : null;
    } catch {
      return null;
    }
  }, []);

  const [flmPrescriptions, setFlmPrescriptions] = useState([]);
  const [loadingFlmPrescriptions, setLoadingFlmPrescriptions] = useState(false);
  const [prescriptionDetails, setPrescriptionDetails] = useState({});
  const [loadingDetails, setLoadingDetails] = useState({});
  const [expandedPrescriptionId, setExpandedPrescriptionId] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [submittingAction, setSubmittingAction] = useState(false);

  const role = user?.role?.toLowerCase?.() ?? "";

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
            doctorName:
              item.doctorName ??
              item.drName ??
              item.doctor?.name ??
              item.doctor ??
              "—",
            points:
              item.points ??
              item.defaultRxnDuration ??
              item.score ??
              item.value ??
              "—",
            createdAt: item.createdAt ?? item.date ?? item.timestamp ?? null,
            dateOfUpload: item.dateOfUpload ?? item.date ?? null,
            timeOfUpload: item.timeOfUpload ?? item.time ?? null,
          };
        })
        .filter(Boolean);

    const fetchFlmPrescriptions = async () => {
      try {
        setLoadingFlmPrescriptions(true);
        const { data } = await axios.get(
          `${BASE_URL}/api/flm/${user.id}/prescriptions/pending`,
          {
            headers: {
              Authorization: token ? `Bearer ${token}` : undefined,
            },
          }
        );

        if (!cancelled) {
          const list = extractList(data);
          setFlmPrescriptions(normalizeList(list));
        }
      } catch (error) {
        console.error("Failed to fetch FLM prescriptions:", error);
        if (!cancelled) {
          toast.error("Unable to load prescriptions for approval.");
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
  }, [role, token, user]);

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

  return {
    id: id ? String(id) : undefined,
    mrId: payload.mrId ?? payload.mr?.id ?? payload.mr?.code ?? "—",
    mrName:
      payload.mrName ??
      payload.mr?.name ??
      payload.mr?.fullName ??
      payload.userName ??
      "—",
    mrZone: payload.mrZone ?? payload.zone ?? payload.mr?.zone ?? "—",
    mrRegion: payload.mrRegion ?? payload.region ?? payload.mr?.region ?? "—",
    mrHq: payload.mrHq ?? payload.hq ?? payload.headquarter ?? payload.headquarters ?? payload.mr?.hq ?? "—",
    doctorName:
      payload.drName ??
      payload.doctorName ??
      payload.doctor?.name ??
      payload.doctor ??
      "—",
    brandName:
      payload.brandName ??
      payload.brand ??
      payload.productName ??
      payload.brand?.name ??
      "—",
    speciality: payload.speciality ?? payload.specialty ?? "—",
    phone: payload.mobNo ?? payload.phone ?? payload.contact ?? "—",
    status: payload.status ?? payload.currentStatus ?? "—",
    brandPoints:
      payload.brandPoints ??
      payload.score ??
      payload.points ??
      payload.defaultRxnDuration ??
      "—",
    totalPoints:
      payload.totalPoints ??
      payload.totalScore ??
      payload.points ??
      "—",
    rxnDuration:
      payload.rxnDuration ??
      payload.defaultRxnDuration ??
      payload.duration ??
      "—",
    noRxns: payload.noRxns ?? payload.rxns ?? payload.count ?? "—",
    scCode: payload.scCode ?? payload.customerCode ?? "—",
    date: payload.dateOfUpload ?? payload.date ?? payload.createdAt ?? null,
    time: payload.timeOfUpload ?? payload.time ?? null,
    proofUrl: payload.prescriptionImage ?? payload.imageUrl ?? "",
  };
};

  const handleFetchPrescriptionDetail = async (prescriptionId) => {
    if (!prescriptionId || !user?.id || role !== "flm") {
      return;
    }

    setLoadingDetails((prev) => ({ ...prev, [prescriptionId]: true }));

    try {
      const { data } = await axios.get(
        `${BASE_URL}/api/flm/${user.id}/prescriptions/${prescriptionId}`,
        {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        }
      );

      const detail = normalizeDetail(data, prescriptionId);
      if (!detail) throw new Error("Invalid prescription response.");

      setPrescriptionDetails((prev) => ({
        ...prev,
        [prescriptionId]: detail,
      }));
    } catch (error) {
      console.error(`Failed to fetch prescription ${prescriptionId}:`, error);
      toast.error("Unable to fetch prescription details.");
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
          : { action: "reject", rejectionReason: rejectReason.trim() };

      const { data } = await axios.post(
        `${BASE_URL}/api/flm/${user.id}/prescriptions/${prescriptionId}/review`,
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
          ? "Prescription approved successfully."
          : "Prescription rejected."
      );

      setFlmPrescriptions((prev) =>
        prev.filter((item) => item.id !== prescriptionId)
      );
      setExpandedPrescriptionId((prev) =>
        prev === prescriptionId ? null : prev
      );

      if (data) {
        const updatedDetail = normalizeDetail(data, prescriptionId);
        if (updatedDetail) {
          setPrescriptionDetails((prev) => ({
            ...prev,
            [prescriptionId]: updatedDetail,
          }));
        }
      } else {
        setPrescriptionDetails((prev) => ({
          ...prev,
          [prescriptionId]: {
            ...(prev[prescriptionId] ?? {}),
            status: type === "approve" ? "Approved" : "Rejected",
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
    <div className="min-h-screen bg-background p-4 pb-20">
      <h1 className="text-lg font-bold text-foreground">Prescriptions Awaiting Approval</h1>

      <section className="mt-6 space-y-4">
        <div className="rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
           
            {loadingFlmPrescriptions && (
              <span className="text-xs text-muted-foreground">Loading...</span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full table-auto divide-y divide-border text-[11px] leading-tight sm:text-sm">
              <thead className="bg-muted/40 text-left uppercase tracking-wide text-muted-foreground text-[10px] sm:text-xs">
                <tr>
                  <th className="px-2 py-2 font-semibold sm:px-3 sm:py-3">
                    MR Name
                  </th>
                  <th className="px-2 py-2 font-semibold sm:px-3 sm:py-3">
                    Dr Name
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

              <tbody className="divide-y divide-border">
                {loadingFlmPrescriptions ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-muted-foreground"
                    >
                      Fetching prescriptions...
                    </td>
                  </tr>
                ) : flmPrescriptions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-muted-foreground"
                    >
                      No prescriptions pending approval right now.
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
                    const displayDoctorName =
                      prescription?.doctorName &&
                      String(prescription.doctorName).trim()
                        ? prescription.doctorName
                        : "—";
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

                    return (
                      <Fragment
                        key={prescription?.id ?? `prescription-${index}`}
                      >
                        <tr className="transition-colors hover:bg-muted/30">
                          <td className="px-2 py-1.5 text-foreground sm:px-3 sm:py-2.5">
                            <span className="block break-words text-foreground text-[12px] sm:text-sm">
                              {displayMrName}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-foreground sm:px-3 sm:py-2.5">
                            <span className="block break-words text-muted-foreground text-[12px] sm:text-sm">
                              {displayDoctorName}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-center text-foreground sm:px-3 sm:py-2.5">
                            <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground sm:px-3 sm:py-1 sm:text-sm">
                              {displayPoints}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-foreground sm:px-3 sm:py-2.5">
                            <span className="block whitespace-nowrap text-[12px] sm:text-sm">
                              {displayDate}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-foreground sm:px-3 sm:py-2.5">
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
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-primary/40 bg-primary/5 text-primary transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60 sm:h-8 sm:w-8"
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
                          <tr className="bg-muted/30">
                            <td colSpan={6} className="px-3 py-3 sm:px-5 sm:py-4">
                              {isLoadingDetail && !detail ? (
                                <p className="text-sm text-muted-foreground">
                                  Loading prescription details...
                                </p>
                              ) : detail ? (
                                <PrescriptionDetailCard
                                  detail={detail}
                                  getDateParts={getDateParts}
                                  userId={user.id}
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
                                  Unable to load prescription details.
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
  onApprove,
  onReject,
  actionLoading,
}) => {
  const statusLower =
    detail.status != null
      ? String(detail.status).toLowerCase()
      : "";
  const statusClasses =
    statusLower === "approved"
      ? "text-green-600"
      : statusLower === "rejected"
      ? "text-red-600"
      : "text-amber-500";

  const statusLabel =
    detail.status && typeof detail.status === "string"
      ? detail.status.replace(/\b\w/g, (char) => char.toUpperCase())
      : detail.status ?? "—";

  const { date, time: fallbackTime } = getDateParts(detail.date);
  const time = detail.time ?? fallbackTime ?? "—";

  return (
    <div className="grid gap-1 rounded-xl border border-dashed border-border bg-background/70 p-4 text-sm text-foreground sm:grid-cols-2">
      <div className="sm:col-span-2 flex items-center gap-2">
        <p className="text-xs font-medium text-muted-foreground">Status</p>
        <p className={`text-sm font-semibold ${statusClasses}`}>{statusLabel}</p>
      </div>

      {/* <InfoBlock label="MR Name" value={detail.mrName} /> */}
      <InfoBlock label="Speciality" value={detail.speciality} />
      <InfoBlock label="MR ID" value={detail.mrId} />
      {/* <InfoBlock label="Doctor Name" value={detail.doctorName} /> */}
      <InfoBlock label="Brand Name" value={detail.brandName} />
      <InfoBlock label="No. Rxns" value={detail.noRxns} />
      <InfoBlock label="Rxn Duration" value={detail.rxnDuration} />
      <InfoBlock label="Score" value={detail.brandPoints} />
      <InfoBlock label="Total Score" value={detail.totalPoints} />
      <InfoBlock label="Mobile No" value={detail.phone} />
      <InfoBlock label="SC Code" value={detail.scCode} />
      <InfoBlock label="HQ" value={detail.mrHq} />
      <InfoBlock label="Zone" value={detail.mrZone} />
      <InfoBlock label="Region" value={detail.mrRegion} />
      {/* <InfoBlock label="Date" value={date} />
      <InfoBlock label="Time" value={time} /> */}

      <div className="sm:col-span-2">
        <p className="text-xs font-medium text-muted-foreground">Proof:</p>
        {detail.id ? (
          <a
            href={`${BASE_URL}/api/flm/${userId}/prescriptions/${detail.id}/download`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/5 px-3 py-1 text-primary transition hover:bg-primary/10"
          >
           <IoMdDownload />

          </a>
        ) : (
          <p className="font-medium">—</p>
        )}
      </div>
      <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onReject}
          disabled={actionLoading}
          className="inline-flex items-center rounded-full border border-destructive/40 px-4 py-2 text-sm font-semibold text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Reject
        </button>
        <button
          type="button"
          onClick={onApprove}
          disabled={actionLoading}
          className="inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {actionLoading ? "Processing..." : "Approve"}
        </button>
      </div>
    </div>
  );
};

const InfoBlock = ({ label, value }) => (
  <div className="flex flex-wrap items-baseline gap-1.5">
    <p className="text-xs font-medium text-muted-foreground">{label}:</p>
    <p className="text-sm text-foreground">
      {value != null && String(value).trim() !== "" ? value : "—"}
    </p>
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-background p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="text-lg font-semibold text-foreground">
          {isApprove ? "Approve Prescription" : "Reject Prescription"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {isApprove
            ? "Are you sure you want to approve this prescription?"
            : "Please provide a reason for rejection. This field is mandatory."}
        </p>

        {!isApprove && (
          <div className="mt-4">
            <label
              htmlFor="rejection-reason"
              className="text-xs uppercase text-muted-foreground"
            >
              Rejection Reason
            </label>
            <textarea
              id="rejection-reason"
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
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
            className="inline-flex items-center rounded-full border border-border px-4 py-2 text-sm font-semibold text-muted-foreground transition hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting || (!isApprove && !rejectReason.trim())}
            className="inline-flex items-center rounded-full border border-primary/40 bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
};

