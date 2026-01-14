import { useEffect, useMemo, useState } from "react";
import axios from "axios";

const BASE_URL = "http://192.168.1.5:4500";

const metricTabs = [
  { key: "moves", label: "Moves" },
  { key: "points", label: "Points" },
  { key: "kills", label: "Kills" },
  { key: "movesEarned", label: "Moves Earned" },
  { key: "movesLost", label: "Moves Lost" },
];

const metricConfigs = {
  moves: { path: "moves", label: "Move Balance" },
  points: { path: "points", label: "Points" },
  kills: { path: "kills", label: "Kills" },
  movesEarned: { path: "moves-earned", label: "Moves Earned" },
  movesLost: { path: "moves-lost", label: "Moves Lost" },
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
`;

const Leaderboard = () => {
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

  const [view, setView] = useState("player");
  const [activeMetric, setActiveMetric] = useState("moves");
  const [division, setDivision] = useState("player");
  const managerLevel = "slm";
  const [limit] = useState("all");
  const [entries, setEntries] = useState([]);
  const [highlight, setHighlight] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState([]);
  const [selectedYearIdx, setSelectedYearIdx] = useState(0);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState(null);
  const [selectedWeek, setSelectedWeek] = useState(null);
  const [filtersLoading, setFiltersLoading] = useState(false);

  const role = user?.role?.toLowerCase?.() ?? "";

  const activeMetricConfig = metricConfigs[activeMetric] ?? metricConfigs.moves;
  const activeMetricTab =
    metricTabs.find((tab) => tab.key === activeMetric) ?? metricTabs[0];
  const isMetricSupported = activeMetricTab && !!activeMetricConfig?.path;
  const shouldShowFilters =
    activeMetric === "moves" ||
    activeMetric === "points" ||
    activeMetric === "kills" ||
    activeMetric === "movesEarned" ||
    activeMetric === "movesLost";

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

  useEffect(() => {
    const fetchFilters = async () => {
      try {
        setFiltersLoading(true);
        const { data } = await axios.get(
          `${BASE_URL}/api/flm/leaderboard/moves/filters`
        );
        if (data?.success && Array.isArray(data.years) && data.years.length > 0) {
          setFilters(data.years);
          setSelectedYearIdx(0);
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

  useEffect(() => {
    let cancelled = false;
    const fetchLeaderboard = async () => {
      if (!token || !isMetricSupported) {
        setEntries([]);
        setHighlight(null);
        return;
      }
      try {
        setLoading(true);
        setError("");
        const params = new URLSearchParams();
        params.append("division", division);
        params.append("limit", String(limit));
        if (division === "team") {
          params.append("managerLevel", managerLevel);
        }
        if (user?.id) {
          params.append("userId", String(user.id));
        }
        if (role) {
          params.append("userRole", role);
        }
        if (shouldShowFilters && selectedWeek?.startDate && selectedWeek?.endDate) {
          params.append("startDate", selectedWeek.startDate);
          params.append("endDate", selectedWeek.endDate);
        }

        const { data } = await axios.get(
          `${BASE_URL}/api/flm/leaderboard/${activeMetricConfig?.path ?? "moves"}?${params.toString()}`,
          {
            headers: {
              Authorization: token ? `Bearer ${token}` : undefined,
            },
          }
        );

        if (!cancelled) {
          if (data?.success) {
            setEntries(Array.isArray(data.data) ? data.data : []);
            setHighlight(data.highlight ?? null);
          } else {
            setEntries([]);
            setHighlight(null);
            setError(data?.message ?? "Unable to load leaderboard.");
          }
        }
      } catch (fetchError) {
        if (!cancelled) {
          console.error("Failed to fetch leaderboard:", fetchError);
          setEntries([]);
          setHighlight(null);
          setError(
            fetchError?.response?.data?.message ??
              "Unable to load leaderboard. Try again later."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchLeaderboard();

    return () => {
      cancelled = true;
    };
  }, [
    activeMetric,
    activeMetricConfig?.path,
    division,
    isMetricSupported,
    limit,
    role,
    selectedWeek,
    shouldShowFilters,
    token,
    user,
  ]);

  const formatMetricLabel = activeMetricConfig?.label ?? "Metric Value";

  const handleMonthSelect = (index) => {
    if (typeof index !== "number" || index < 0) return;
    if (selectedMonthIdx === index) {
      setSelectedMonthIdx(null);
      setSelectedWeek(null);
      return;
    }
    setSelectedMonthIdx(index);
    setSelectedWeek(null);
  };

  const handleWeekSelect = (week) => {
    if (week && typeof week === "object") {
      setSelectedWeek(week);
    }
  };

  const handleClearFilter = () => {
    setSelectedMonthIdx(null);
    setSelectedWeek(null);
  };

  return (
    <>
      <style>{SCROLLBAR_STYLES}</style>
      <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-1 pb-20 text-slate-900 font-sans">
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <div className="space-y-1 rounded-2xl border border-slate-200 bg-white/80 px-2 py-2 shadow-sm backdrop-blur">
          <div className="py-1 flex rounded-full border border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase">
            {[
              { key: "player", label: "Player Rank" },
              { key: "team", label: "Team Rank" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setView(tab.key);
                  setDivision(tab.key === "team" ? "team" : "player");
                }}
                className={`flex-1 rounded-full px-3 py-1 transition ${
                  view === tab.key
                    ? "bg-gradient-to-r from-sky-100 via-indigo-100 to-purple-100 text-slate-700 shadow-inner shadow-indigo-100"
                    : "text-slate-500"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex rounded-full border border-slate-200 bg-slate-50 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
            {metricTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveMetric(tab.key)}
                className={`flex-1 px-2 py-2 transition whitespace-nowrap ${
                  activeMetric === tab.key
                    ? "bg-gradient-to-r from-sky-500/80 via-indigo-500/80 to-purple-500/80 text-white shadow-sm shadow-indigo-200"
                    : "text-slate-500"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {shouldShowFilters && (
            <div className="rounded-2xl border border-slate-100 bg-white/70 p-2 shadow-inner">
              <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                {selectedWeek && (
                  <button
                    type="button"
                    onClick={handleClearFilter}
                    className="ml-auto rounded-full border border-rose-200 px-2 py-0.5 text-rose-600 hover:bg-rose-50"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="scroll-slim flex items-center gap-1 overflow-x-auto my-2 pb-0.5 text-[10px] font-semibold text-slate-500">
                  {filtersLoading ? (
                    <span>Loading...</span>
                  ) : filters.length === 0 ? (
                    <span>Filters unavailable</span>
                  ) : (
                    filters.map((yearObj, idx) => (
                      <button
                        key={yearObj?.year ?? idx}
                        type="button"
                        onClick={() => {
                          if (typeof idx === "number" && idx >= 0) {
                            setSelectedYearIdx(idx);
                            setSelectedMonthIdx(null);
                            setSelectedWeek(null);
                          }
                        }}
                        className={`flex-shrink-0 rounded-full border px-3 py-0.5 ${
                          selectedYearIdx === idx
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "border-slate-200 text-slate-500"
                        }`}
                      >
                        {yearObj?.year ?? "—"}
                      </button>
                    ))
                  )}
                </div>

                {months.length > 0 && (
                  <div className="scroll-slim flex items-center gap-1 overflow-x-auto pb-0.5 text-[10px] font-semibold text-slate-600">
                    {months.map((month, idx) => (
                      <button
                        key={`${selectedYear?.year ?? "unknown"}-${month?.month ?? idx}`}
                        type="button"
                        onClick={() => handleMonthSelect(idx)}
                        className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 ${
                          selectedMonthIdx === idx
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "border-slate-200 text-slate-500"
                        }`}
                      >
                        {month?.monthName ? month.monthName.slice(0, 3).toUpperCase() : "—"}
                      </button>
                    ))}
                  </div>
                )}

                {selectedMonthIdx != null && weeks.length > 0 && (
                  <div className="scroll-slim flex gap-1.5 overflow-x-auto pb-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                    {weeks.map((week, idx) => (
                      <button
                        key={`${week?.startDate ?? "start"}-${week?.endDate ?? "end"}-${idx}`}
                        type="button"
                        onClick={() => week && handleWeekSelect(week)}
                        className={`flex-shrink-0 rounded-2xl border px-3 py-1 text-left ${
                          selectedWeek === week
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        <div className="text-[10px]">{week?.label ?? "—"}</div>
                        <div className="text-[8px] lowercase text-slate-400">
                          {week?.startDate ?? "—"} → {week?.endDate ?? "—"}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white/95 px-1 py-1 shadow-sm">

          {isMetricSupported && highlight && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-500">
                Your Rank
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="font-semibold text-amber-800">
                  #{highlight?.rank ?? "—"} •{" "}
                  {division === "team"
                    ? highlight?.managerName ?? "—"
                    : highlight?.flmName ?? "—"}
                </span>
                <span className="font-semibold">
                  {formatMetricLabel}: {highlight?.metricValue ?? 0}
                </span>
              </div>
            </div>
          )}

          <div className="mt-4 overflow-x-auto scroll-slim">
            <table className="w-full table-auto divide-y divide-slate-100 text-[11px] text-center tracking-wide text-slate-500 sm:text-xs">
              <thead className="bg-gradient-to-r from-slate-50 via-indigo-50 to-purple-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold">Rank</th>
                  <th className="px-3 py-2 font-semibold">
                    {division === "team" ? "Manager" : "Player"}
                  </th>
                  <th className="px-3 py-2 whitespace-nowrap font-semibold">{formatMetricLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                {loading ? (
                  <tr>
                    <td
                      colSpan={division === "team" ? 4 : 3}
                      className="px-4 py-6 text-center text-[11px] text-slate-400"
                    >
                      Loading leaderboard...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      colSpan={division === "team" ? 4 : 3}
                      className="px-4 py-6 text-center text-[11px] text-rose-500"
                    >
                      {error}
                    </td>
                  </tr>
                ) : entries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={division === "team" ? 4 : 3}
                      className="px-4 py-6 text-center text-[11px] text-slate-400"
                    >
                      No leaderboard data available.
                    </td>
                  </tr>
                ) : (
                  entries.map((entry, entryIdx) => {
                    const isHighlighted =
                      highlight &&
                      ((division === "team" &&
                        highlight?.managerId &&
                        entry?.managerId &&
                        entry.managerId === highlight.managerId) ||
                        (division === "player" &&
                          highlight?.flmId &&
                          entry?.flmId &&
                          entry.flmId === highlight.flmId));
                    return (
                      <tr
                        key={
                          division === "team"
                            ? entry?.managerId ?? entry?.rank ?? entryIdx
                            : entry?.flmId ?? entry?.rank ?? entryIdx
                        }
                        className={`text-[12px] sm:text-sm ${
                          isHighlighted
                            ? "bg-amber-50 font-semibold text-primary shadow-sm shadow-amber-200"
                            : ""
                        }`}
                      >
                        <td className="px-3 py-2 text-slate-500">#{entry?.rank ?? "—"}</td>
                        <td className="px-3 py-2 text-slate-800">
                          {division === "team"
                            ? entry?.managerName ?? "—"
                            : entry?.flmName ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-900">
                          {entry?.metricValue ?? 0}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
    </>
  );
};

export default Leaderboard;