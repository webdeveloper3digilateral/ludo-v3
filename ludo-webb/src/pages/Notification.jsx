import React, { useState, useEffect, useMemo } from "react";
import axios from "axios";
import { FaChevronDown, FaCalendarAlt } from "react-icons/fa";

const Notification = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split("T")[0]
  ); // ✅ NEW: Format YYYY-MM-DD
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false); // ✅ NEW
  const [loadingNotifications, setLoadingNotifications] = useState(false);

  // ✅ Safely read & parse once
  const { boardId, playerId } = useMemo(() => {
    try {
      const currentBoardRaw = localStorage.getItem("currentBoard");
      const userRaw = localStorage.getItem("user");

      const currentBoard = currentBoardRaw ? JSON.parse(currentBoardRaw) : null;
      const user = userRaw ? JSON.parse(userRaw) : null;

      return {
        boardId: currentBoard?.boardId ?? null,
        playerId: user?.id ?? null,
      };
    } catch (e) {
      console.error("Error parsing localStorage for notification:", e);
      return { boardId: null, playerId: null };
    }
  }, []);

  useEffect(() => {
    if (!boardId || !playerId) {
      setLoading(false);
      return;
    }
    fetchNotifications(boardId, playerId);
  }, [boardId, playerId]);

  const fetchNotifications = async (boardId, playerId) => {
    try {
      setLoading(true);
      setLoadingNotifications(true);
      const res = await axios.get("https://ludorx3.digilateral.com/api/notifications", {
        params: { boardId, playerId },
      });

      if (res.data.ok) {
        setNotifications(res.data.data);
      }
    } catch (err) {
      console.error("Error fetching notifications:", err);
    } finally {
      setLoading(false);
      setLoadingNotifications(false);
    }
  };

  const markAllAsRead = async () => {
    try {
      await axios.post(
        "https://ludorx3.digilateral.com/api/notifications/mark-all-read",
        { 
          boardId,
          playerId,
        }
      );
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      console.error("Error marking all as read:", err);
    }
  };

  // ✅ NEW: Date picker handlers
  const handleDateChange = (e) => {
    setSelectedDate(e.target.value);
  };

  const handleResetToToday = () => {
    setSelectedDate(new Date().toISOString().split("T")[0]);
  };

  const getIcon = (type) => {
    switch (type) {
      case "dice_roll":
        return "🎲";
      case "kill":
        return "⚔️";
      case "home":
        return "🏠";
      case "winner":
        return "🏆";
      case "pawn_unlock":
        return "🔓";
      default:
        return "📢";
    }
  };

  // Type filter options
  const typeFilters = [
    { value: "all", label: "All Types", icon: "📢" },
    { value: "dice_roll", label: "Dice Rolls", icon: "🎲" },
    { value: "kill", label: "Kills", icon: "⚔️" },
    { value: "home", label: "Home", icon: "🏠" },
    { value: "winner", label: "Winners", icon: "🏆" },
  ];

  const selectedFilterLabel =
    typeFilters.find((f) => f.value === filter)?.label || "All Types";

  // ✅ NEW: Filter by selected date
  const filterByDate = (notification) => {
    const notifDate = new Date(notification.createdAt);
    const selected = new Date(selectedDate + "T00:00:00");

    const notifDateOnly = new Date(
      notifDate.getFullYear(),
      notifDate.getMonth(),
      notifDate.getDate()
    );
    const selectedDateOnly = new Date(
      selected.getFullYear(),
      selected.getMonth(),
      selected.getDate()
    );

    return notifDateOnly.getTime() === selectedDateOnly.getTime();
  };

  // Apply both type and date filters
  const filteredNotifications = notifications
    .filter((n) => (filter === "all" ? true : n.type === filter))
    .filter(filterByDate);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  // ✅ Format date for display
  const formatDisplayDate = (dateStr) => {
    const date = new Date(dateStr + "T00:00:00");
    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split("T")[0];

    if (dateStr === todayStr) return "Today";
    if (dateStr === yesterdayStr) return "Yesterday";

    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  if (!boardId || !playerId) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-red-500 text-center">
          <p className="text-xl font-bold mb-2">⚠️ No Board Found</p>
          <p className="text-sm">Please join a game first</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-500">Loading notifications...</div>
      </div>
    );
  }

return (
<div
  className="max-w-4xl mx-auto p-3 min-h-screen flex flex-col bg-no-repeat bg-cover bg-center"
  style={{ backgroundImage: "url('/newAssets/bgMain.png')" }}
>

    {/* Top Controls */}
    <div className="flex mb-3 justify-between">

                <div className="flex items-center gap-1 text-lg font-semibold text-white">
            {/* <FaBell className="text-purple-600" /> */}
            <span>Notifications</span>
          </div>
      {/* Date Picker */}
      <div className="relative">
        <button
          onClick={() => setIsDatePickerOpen(!isDatePickerOpen)}
          className="flex items-center gap-2 px-3 py-1 bg-gradient-to-br from-[#1c3a82] to-[#000078] text-white rounded-lg text-sm font-medium"
        >
          <FaCalendarAlt />
          <span>{formatDisplayDate(selectedDate)}</span>
          <FaChevronDown
            className={`transition-transform ${
              isDatePickerOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {isDatePickerOpen && (
          <div className="absolute right-0 z-20 mt-2 w-60 rounded-xl bg-[#1c3a82] p-3 text-[11px] text-white shadow-lg">
            <label className="text-[10px] font-semibold uppercase tracking-wide">
              Pick a date
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={handleDateChange}
              className="mt-1 w-full rounded-lg border border-slate-500 bg-transparent px-2 py-1 text-[12px] text-white outline-none focus:border-green-400"
            />
            <button
              type="button"
              onClick={() => {
                handleResetToToday();
                setIsDatePickerOpen(false);
              }}
              className="mt-2 w-full rounded-full border border-slate-500 bg-green-500/10 px-3 py-1 text-[11px] font-semibold transition hover:bg-green-500/20"
            >
              Reset to Today
            </button>
          </div>
        )}
      </div>
    </div>

    {/* Silver Notification Container */}
    <div className=" h-[80vh]">
      <div className="rounded-xl shadow-md bg-linear-to-r from-[#bbbbbc] to-[#ffffff] p-1 h-full flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-1 border-b border-black/10">


          {/* <span className="text-[10px] text-gray-500">
            {formatDisplayDate(selectedDate)}
          </span> */}
        </div>

        {/* Content */}
        {loadingNotifications ? (
          <div className="text-xs text-gray-500 px-3 py-2">
            Loading activity…
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="text-xs text-gray-400 px-3 py-4 text-center">
            No notifications for this date
          </div>
        ) : (
         <ul className="space-y-1 pr-1 flex-1 overflow-y-auto mt-1">
            {filteredNotifications.map((n) => (
              <li
                key={`${n.id}-${n.createdAt}`}
                className="text-xs shadow-md bg-linear-to-r from-[#bbbbbc] to-[#ffffff] rounded-lg px-2 py-1"
              >
                <div className="flex justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="font-medium text-gray-800">
                      • {n.message}
                    </span>

                    {n.teamName && (
                      <span className="text-[10px] text-gray-500">
                        {n.teamName}
                      </span>
                    )}
                  </div>

                  {/* <span className="text-[9px] text-gray-400 whitespace-nowrap">
                    {formatTimeToParts(n.createdAt).join(" ")}
                  </span> */}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  </div>
);

};

export default Notification;
