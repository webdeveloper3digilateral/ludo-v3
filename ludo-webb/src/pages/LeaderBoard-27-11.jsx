import { useEffect, useState } from "react";
import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";

const playerMetricTabs = [
  { key: "points", label: "Points", icon: "/icons/point.png" },
  { key: "diceRolls", label: "Dice Rolls", icon: "/icons/dice-rolls.png" },
];

const teamMetricTabs = [
  // { key: "points", label: "Points" },
  { key: "diceRolls", label: "Dice Rolls", icon: "/icons/dice-rolls.png" },
  { key: "moves", label: "Moves", icon: "/icons/moves.png" },
  { key: "movesEarned", label: "Moves Gained", icon: "/icons/plus.png" },
  { key: "movesLost", label: "Moves Lost", icon: "/icons/minus.png" },
  { key: "kills", label: "Kills", icon: "/icons/queen.png" },
  { key: "home", label: "Home", icon: "/icons/home.png" },
];

const metricConfigs = {
  moves: { path: "moves", label: "Move Balance" },
  points: { path: "mr-points", label: "Points" },
  kills: { path: "kills", label: "Kills" },
  movesEarned: { path: "moves-earned", label: "Moves Gained" },
  movesLost: { path: "moves-lost", label: "Moves Lost" },
  diceRolls: { path: "dice-roll-balance", label: "Dice Rolls" },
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
`;

const Leaderboard = () => {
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

  const [view, setView] = useState("team");
  const [activeMetric, setActiveMetric] = useState("diceRolls");
  const [division, setDivision] = useState("team");
  const managerLevel = "flm";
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
  const [flmMrIds, setFlmMrIds] = useState([]);
  const [brandOptions, setBrandOptions] = useState([]);
  const [selectedBrand, setSelectedBrand] = useState("");
  const [brandsLoading, setBrandsLoading] = useState(false);

  const role = user?.role?.toLowerCase?.() ?? "";
  const isFlm = role === "flm";

  const currentMetricTabs = division === "player" ? playerMetricTabs : teamMetricTabs;
  const activeMetricConfig = metricConfigs[activeMetric] ?? metricConfigs.points;
  const activeMetricTab =
    currentMetricTabs.find((tab) => tab.key === activeMetric) ?? currentMetricTabs[0];
  const isMetricSupported = activeMetricTab && !!activeMetricConfig?.path;
  const shouldShowFilters =
    division === "player"
      ? activeMetric === "points" || activeMetric === "diceRolls"
      : activeMetric === "moves" ||
    activeMetric === "points" ||
        activeMetric === "diceRolls" ||
    activeMetric === "kills" ||
    activeMetric === "movesEarned" ||
        activeMetric === "movesLost" ||
        activeMetric === "home";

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
          `${BASE_URL}/api/flm/leaderboard/filters`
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
    const fetchBrands = async () => {
      if (!token || activeMetric !== "points") {
        setBrandOptions([]);
        setSelectedBrand(""); // Clear brand selection when not on points
        return;
      }
      try {
        setBrandsLoading(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/brands`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const normalizeBrands = (rawList) => {
            if (!Array.isArray(rawList)) return [];
            return rawList
              .map((item) => {
                if (!item) return null;
                if (typeof item === "string") {
                  return { id: item, name: item };
                }
                if (typeof item === "object") {
                  const id = item.id ?? item.brandCode ?? item.brandId ?? item.brandName;
                  const name = item.brandName ?? item.name ?? item.displayName ?? id;
                  if (!id || !name) return null;
                  return { id: String(id), name: String(name) };
                }
                return null;
              })
              .filter(Boolean);
          };

          const extractArray = (payload) => {
            if (Array.isArray(payload)) return payload;
            if (!payload || typeof payload !== "object") return [];
            if (Array.isArray(payload.brands)) return payload.brands;
            if (Array.isArray(payload.data)) return payload.data;
            if (payload.data) return extractArray(payload.data);
            return [];
          };

          const normalized = normalizeBrands(extractArray(data));
          setBrandOptions(normalized);
        }
      } catch (error) {
        console.error("Failed to fetch brands:", error);
        if (!cancelled) {
          setBrandOptions([]);
        }
      } finally {
        if (!cancelled) {
          setBrandsLoading(false);
        }
      }
    };

    fetchBrands();

    return () => {
      cancelled = true;
    };
  }, [token, activeMetric]);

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
        // Date filters for metrics that support them
        if (shouldShowFilters && selectedWeek?.startDate && selectedWeek?.endDate) {
          params.append("startDate", selectedWeek.startDate);
          params.append("endDate", selectedWeek.endDate);
        }
        // Add brand filter for points metric
        if (activeMetric === "points" && selectedBrand) {
          const selectedBrandObj = brandOptions.find(b => b.id === selectedBrand);
          if (selectedBrandObj) {
            // Try brandId first, fallback to brandName
            params.append("brandId", selectedBrandObj.id);
            params.append("brandName", selectedBrandObj.name);
          }
        }

        const { data } = await axios.get(
          `${BASE_URL}/api/flm/leaderboard/${activeMetricConfig?.path ?? "points"}?${params.toString()}`,
          {
            headers: {
              Authorization: token ? `Bearer ${token}` : undefined,
            },
          }
        );

        if (!cancelled) {
          if (data?.success) {
            const entriesData = Array.isArray(data.data) ? data.data : [];
            setEntries(entriesData);
            
            // If user is FLM and division is player, find all their MRs and get highest rank
            if (isFlm && division === "player" && user?.id && entriesData.length > 0) {
              // Get all MRs that are highlighted (belong to this FLM)
              const flmMrEntries = entriesData.filter(entry => entry?.isHighlighted === true);
              
              if (flmMrEntries.length > 0) {
                // Find the highest rank (lowest rank number)
                const highestRankEntry = flmMrEntries.reduce((highest, current) => {
                  return (current?.rank ?? Infinity) < (highest?.rank ?? Infinity) ? current : highest;
                });
                
                // Store MR IDs for highlighting
                const mrIds = flmMrEntries.map(entry => entry?.mrId).filter(Boolean);
                setFlmMrIds(mrIds);
                
                // Set highlight to show the highest rank
                setHighlight({
                  ...highestRankEntry,
                  isFlmHighest: true,
                  totalMrs: flmMrEntries.length
                });
              } else {
                setFlmMrIds([]);
                setHighlight(data.highlight ?? null);
              }
            } else {
              setFlmMrIds([]);
            setHighlight(data.highlight ?? null);
            }
          } else {
            setEntries([]);
            setHighlight(null);
            setFlmMrIds([]);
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
    selectedBrand,
    brandOptions,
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

  const handleBrandChange = (e) => {
    setSelectedBrand(e.target.value);
  };

  const handleClearBrand = () => {
    setSelectedBrand("");
  };

  return (
    <>
      <style>{SCROLLBAR_STYLES}</style>
      <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-1 pb-20 text-slate-900 font-sans">
      <div className="mx-auto flex max-w-5xl flex-col gap-2">
        <div className="space-y-1 rounded-2xl border border-slate-200 bg-white/80 px-2 py-1 shadow-sm backdrop-blur">
          {shouldShowFilters && (
            <div className="rounded-2xl border border-slate-100 bg-white/70 p-1.5 shadow-inner">
              <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                {(selectedWeek || (activeMetric === "points" && selectedBrand)) && (
              <button
                type="button"
                onClick={() => {
                      handleClearFilter();
                      handleClearBrand();
                    }}
                    className="ml-auto rounded-full border border-rose-200 px-2 py-0.5 text-rose-600 hover:bg-rose-50"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-1">
                <div className="scroll-slim flex items-center gap-1 overflow-x-auto my-1 pb-0.5 text-[10px] font-semibold text-slate-500">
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
                            ? "border-slate-200 bg-gradient-to-r from-sky-100 via-indigo-100 to-purple-100 text-slate-700 shadow-inner shadow-indigo-100"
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
                            ? "border-slate-200 bg-gradient-to-r from-sky-100 via-indigo-100 to-purple-100 text-slate-700 shadow-inner shadow-indigo-100"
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
                            ? "border-slate-200 bg-gradient-to-r from-sky-100 via-indigo-100 to-purple-100 text-slate-700 shadow-inner shadow-indigo-100"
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
          <div className="px-1 py-1 flex rounded-full border border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase">
            {[
              { key: "team", label: "Team Rank", icon: "/icons/team-lead.png" },
              { key: "player", label: "Player Rank", icon: "/icons/icons8-person-40.png" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  const newDivision = tab.key === "team" ? "team" : "player";
                  setView(tab.key);
                  setDivision(newDivision);
                  // Always set to "points" when switching to player division
                  if (newDivision === "player") {
                    setActiveMetric("points");
                  } else {
                    // For team division, reset if current metric is not available
                    const newMetricTabs = teamMetricTabs;
                    const isCurrentMetricAvailable = newMetricTabs.some(t => t.key === activeMetric);
                    if (!isCurrentMetricAvailable) {
                      setActiveMetric(newMetricTabs[0]?.key ?? "diceRolls");
                    }
                  }
                }}
                className={`flex-1 rounded-full px-3 py-1 transition flex items-center justify-center gap-1 ${
                  view === tab.key
                    ? "bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 text-slate-700 shadow-inner shadow-indigo-200"
                    : "text-slate-500"
                }`}
              >
                {tab.icon && (
                  <img 
                    src={tab.icon} 
                    alt={tab.label}
                    className="w-5 h-5 object-contain min-w-[20px] min-h-[20px]"
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                )}
                {tab.label}
              </button>
            ))}
          </div>
          <div className="px-1 py-1 flex rounded-full border border-slate-200 bg-slate-50 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
            {currentMetricTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveMetric(tab.key)}
                className={`flex-1 rounded-full px-3 py-2 transition flex items-center justify-center gap-1 ${
                  activeMetric === tab.key
                    ? "bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 text-slate-700 shadow-inner shadow-indigo-200"
                    : "text-slate-500"
                }`}
              >
                {tab.icon && (
                  <img 
                    src={tab.icon} 
                    alt={tab.label}
                    className="w-4 h-4 object-contain"
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                )}
                {tab.label}
              </button>
            ))}
          </div>
          {/* Brand Filter for Points - below metric tabs */}
          {activeMetric === "points" && (
            <div className="rounded-lg border border-slate-200 bg-white/70 px-2 py-1">
              <label className="block text-[9px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                Brand
              </label>
              <select
                value={selectedBrand}
                onChange={handleBrandChange}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] text-slate-700 shadow-sm focus:border-primary focus:outline-none"
                disabled={brandsLoading}
              >
                <option value="">
                  {brandsLoading ? "Loading brands..." : "All Brands"}
                </option>
                {brandOptions.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <section className="space-y-2 rounded-2xl border border-slate-200 bg-white/95 px-1 py-1 shadow-sm">

          {isMetricSupported && highlight && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-500">
                {isFlm && division === "player" && highlight?.isFlmHighest
                  ? `Highest Rank Among Your (${highlight?.totalMrs ?? 0}) MRs`
                  : "Your Rank"}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-amber-800">
                  #{highlight?.rank ?? "—"} •{" "}
                  {division === "team"
                    ? highlight?.managerName ?? "—"
                    : highlight?.mrName ?? highlight?.flmName ?? "—"}
                </span>
                <span className="font-semibold flex items-center gap-1">
                  {activeMetricTab?.icon && (
                    <img 
                      src={activeMetricTab.icon} 
                      alt={formatMetricLabel}
                      className="w-4 h-4 object-contain"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  )}
                  {highlight?.metricValue ?? highlight?.totalPoints ?? highlight?.diceRollBalance ?? highlight?.totalDiceRollBalance ?? highlight?.totalHomePawns ?? 0}
                </span>
              </div>
            </div>
          )}

          <div className="mt-2 overflow-x-auto scroll-slim">
            <table className="w-full table-auto divide-y divide-slate-100 text-[11px] text-center tracking-wide text-slate-500 sm:text-xs">
              <thead className="bg-gradient-to-r from-sky-100 via-indigo-100 to-purple-100 text-slate-700 shadow-inner shadow-indigo-100">
                <tr>
                  <th className="px-2 py-1.5 text-center font-semibold">Rank</th>
                  <th className="px-2 py-1.5 text-center font-semibold">
                    {division === "team" ? "Captain" : "Player"}
                  </th>
                  <th className="px-2 py-1.5 text-center font-semibold">Team</th>
                  <th className="px-2 py-1.5 text-center whitespace-nowrap font-semibold">{formatMetricLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-4 text-center text-[11px] text-slate-400"
                    >
                      Loading leaderboard...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-4 text-center text-[11px] text-rose-500"
                    >
                      {error}
                    </td>
                  </tr>
                ) : entries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-4 text-center text-[11px] text-slate-400"
                    >
                      No leaderboard data available.
                    </td>
                  </tr>
                ) : (
                  entries.map((entry, entryIdx) => {
                    // Check if entry is highlighted (from API response or FLM's MRs)
                    const isHighlightedFromApi = entry?.isHighlighted === true;
                    
                    const isHighlighted =
                      isHighlightedFromApi ||
                      (highlight &&
                      ((division === "team" &&
                          highlight?.managerId &&
                          entry?.managerId &&
                        entry.managerId === highlight.managerId) ||
                        (division === "player" &&
                            ((highlight?.mrId && entry?.mrId && entry.mrId === highlight.mrId) ||
                             (highlight?.flmId && entry?.flmId && entry.flmId === highlight.flmId)))));
                    
                    const teamName = entry?.teamName ?? entry?.team ?? "";
                    const sanitizedTeamName = teamName ? String(teamName).trim().replace(/[^a-zA-Z0-9\s]/g, "").replace(/\s+/g, "") : "";
                    
                    return (
                      <tr
                        key={
                          division === "team"
                            ? entry?.managerId ?? entry?.rank ?? entryIdx
                            : entry?.mrId ?? entry?.flmId ?? entry?.rank ?? entryIdx
                        }
                        className={`text-[12px] sm:text-sm ${
                          isHighlighted
                            ? "bg-amber-50 font-semibold text-primary shadow-sm shadow-amber-200"
                            : ""
                        }`}
                      >
                        <td className="px-2 py-1.5 text-center text-slate-500">#{entry?.rank ?? "—"}</td>
                        <td className="px-2 py-1.5 text-center text-slate-800">
                          {division === "team"
                            ? entry?.managerName ?? "—"
                            : entry?.mrName ?? entry?.flmName ?? "—"}
                        </td>
                        <td className="px-2 py-1.5 text-center text-slate-800">
                          {teamName ? (
                            <TeamLogoCell teamName={sanitizedTeamName} displayName={teamName} />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-center text-slate-900">
                          {entry?.metricValue ?? entry?.totalPoints ?? entry?.diceRollBalance ?? entry?.totalDiceRollBalance ?? entry?.totalHomePawns ?? 0}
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

const TeamLogoCell = ({ teamName, displayName }) => {
  const [showImage, setShowImage] = useState(true);
  const [imageFormat, setImageFormat] = useState('png');

  if (!teamName) {
    return <span className="text-[12px] sm:text-sm">—</span>;
  }

  // Try different image formats
  const getImageSrc = () => {
    if (imageFormat === 'png') return `/teamLogo/${teamName}.png`;
    if (imageFormat === 'svg') return `/teamLogo/${teamName}.svg`;
    if (imageFormat === 'jpg') return `/teamLogo/${teamName}.jpg`;
    return null;
  };

  const handleImageError = () => {
    if (imageFormat === 'png') {
      setImageFormat('svg');
    } else if (imageFormat === 'svg') {
      setImageFormat('jpg');
    } else {
      setShowImage(false);
    }
  };

  if (!showImage) {
    return <span className="text-[12px] sm:text-sm">{displayName}</span>;
  }

  return (
    <div className="flex items-center justify-center">
      <img
        src={getImageSrc()}
        alt={displayName}
        className="w-8 h-8 object-contain"
        onError={handleImageError}
      />
    </div>
  );
};

export default Leaderboard;