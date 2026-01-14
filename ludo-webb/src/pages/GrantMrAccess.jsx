import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { MdArrowBack } from "react-icons/md";


function formatISTDate(dateString) {
  const date = new Date(dateString);
  const day = date.getDate();
  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month}, ${year}`;
}
const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";


export default function GrantMrAccess() {
  const [user, setUser] = useState(null);
  const [mrs, setMrs] = useState([]);
  const [loadingMrs, setLoadingMrs] = useState(false);
  const [selectedMrId, setSelectedMrId] = useState("");
  const [selectedBoardId, setSelectedBoardId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const localUser = JSON.parse(localStorage.getItem("user"));
    if (!localUser || localUser?.role !== "FLM") {
      navigate("/home");
      return;
    }
    setUser(localUser);
  }, [navigate]);

  // Fetch data when user is available
  useEffect(() => {
    if (!user?.id) return;

    const loadData = async () => {
      // Fetch MRs
      try {
        setLoadingMrs(true);
        const response = await axios.get(
          `${BASE_URL}/api/flm/${user.id}/mrs?role=flm`
        );
        if (response.data?.success) {
          const allMrs = response.data.data?.flms?.flatMap(flm => flm.mrs || []) || [];
          setMrs(allMrs);
        }
      } catch (err) {
        console.error("Error fetching MRs:", err);
        toast.error("Failed to fetch MRs");
      } finally {
        setLoadingMrs(false);
      }

      // Fetch boards where FLM is a player, status is active, and endTime hasn't passed
      try {
        const response = await axios.get(
          `${BASE_URL}/api/flm/${user.id}/boards/active`
        );
        if (response.data.success) {
          setBoards(response.data.data || []);
        }
      } catch (err) {
        console.error("Error fetching boards:", err);
      }
    };

    loadData();
  }, [user]);

  const formatFriendlyError = (errorMessage) => {
    if (!errorMessage) return errorMessage;

    // Handle "endDate must be in the future" error
    if (errorMessage.toLowerCase().includes("enddate must be in the future")) {
      return "End date must be in the future. Please select a date that hasn't passed yet.";
    }

    // Handle "endDate must be on or after startDate" error
    if (errorMessage.toLowerCase().includes("enddate must be on or after startdate")) {
      return "End date must be on or after the start date.";
    }

    // Extract dates from error message using regex
    const startDateMatch = errorMessage.match(/Access startDate \(([^)]+)\)/);
    const endDateMatch = errorMessage.match(/Access endDate \(([^)]+)\)/);
    const boardStartTimeMatch = errorMessage.match(/board startTime \(([^)]+)\)/);
    const boardEndTimeMatch = errorMessage.match(/board endTime \(([^)]+)\)/);

    // Format dates if found
    const formatDateFromString = (dateStr) => {
      try {
        // Try parsing as ISO date first (2025-12-17)
        if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
          return formatISTDate(dateStr);
        }
        // Try parsing as full date string
        const date = new Date(dateStr);
        if (!isNaN(date.getTime())) {
          return formatISTDate(date.toISOString());
        }
        return dateStr;
      } catch {
        return dateStr;
      }
    };

    // Build friendly message
    if (startDateMatch && boardStartTimeMatch) {
      const accessDate = formatDateFromString(startDateMatch[1]);
      const boardDate = formatDateFromString(boardStartTimeMatch[1]);
      return `Access start date (${accessDate}) must be on or after board start date (${boardDate})`;
    }

    if (endDateMatch && boardEndTimeMatch) {
      const accessDate = formatDateFromString(endDateMatch[1]);
      const boardDate = formatDateFromString(boardEndTimeMatch[1]);
      return `Access end date (${accessDate}) must be on or before board end date (${boardDate})`;
    }

    // Fallback to original message if pattern doesn't match
    return errorMessage;
  };

  const handleGrantAccess = async () => {
    if (!selectedMrId || !selectedBoardId || !startDate) {
      toast.error("Please select an MR, board, and start date");
      return;
    }
  
    try {
      setLoading(true);
      const mrsPayload = [{
        mrId: selectedMrId,
        boardId: parseInt(selectedBoardId),
        startDate,
        endDate: endDate || startDate,
      }];
  
      const response = await axios.post(
        `${BASE_URL}/api/flm/${user.id}/mrs/give-access`,
        { mrs: mrsPayload }
      );
  
      if (response.data?.success) {
        toast.success(response.data.message || "Access granted successfully");
        navigate("/mr-access");
      } else {
        // Show user-friendly error message
        const errs = response.data?.errors;
        if (errs?.length && errs[0]?.error) {
          const friendlyMessage = formatFriendlyError(errs[0].error);
          toast.error(friendlyMessage);
        } else {
          toast.error(response.data?.message || "Failed to grant access");
        }
      }
    } catch (err) {
      // Show user-friendly error message even on catch
      const apiError = err.response?.data;
      if (apiError?.errors?.length && apiError.errors[0]?.error) {
        const friendlyMessage = formatFriendlyError(apiError.errors[0].error);
        toast.error(friendlyMessage);
      } else {
        toast.error(apiError?.message || "Error granting access");
      }
      console.error("Error granting access:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-green-50 via-yellow-50 to-blue-50 px-4 py-4 pb-20">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-start mb-4">
          <button
            onClick={() => navigate("/mr-access")}
            className="text-blue-600 hover:text-blue-800 font-semibold text-sm"
          >
            <MdArrowBack size={20} />
          </button>
          <h1 className="text-xl font-bold text-gray-800 ml-2">Grant MR Access</h1>
        </div>

        {/* Form */}
        <div className="bg-white rounded-xl shadow-md px-4 py-4 border border-blue-200">
          <div className="space-y-6">
            {/* Select Board */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Select Board <span className="text-red-500">*</span>
              </label>
              <select
                value={selectedBoardId}
                onChange={(e) => setSelectedBoardId(e.target.value)}
                className="w-full px-2 py-1 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Choose a board...</option>
                {boards.map((board) => (
                  <option key={board.id} value={board.id}>
                    Board {board.id} ({formatISTDate(board.startTime)} - {formatISTDate(board.endTime)})
                  </option>
                ))}
              </select>
            </div>

            {/* Select MR */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Select MR <span className="text-red-500">*</span>
              </label>
              <div className="max-h-60 overflow-y-auto border border-gray-300 rounded-lg p-1">
                {loadingMrs ? (
                  <div className="text-center py-4">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500 mx-auto"></div>
                    <p className="text-gray-400 text-xs mt-2">Loading MRs...</p>
                  </div>
                ) : mrs.length === 0 ? (
                  <p className="text-xs text-gray-500 text-center py-2">No MRs available</p>
                ) : (
                  mrs.map((mr) => (
                    <label
                      key={mr.mrId}
                      className="flex items-center gap-2 p-1 hover:bg-gray-50 rounded cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="selectedMr"
                        value={mr.mrId}
                        checked={selectedMrId === mr.mrId}
                        onChange={(e) => {
                          setSelectedMrId(e.target.value);
                        }}
                        className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                      />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-800">{mr.mrName}</p>
                        <p className="text-xs text-gray-600">{mr.mrId}</p>
                      </div>
                    </label>
                  ))
                )}
              </div>
              <p className="text-xs text-gray-500 mt-2">Only one MR can have access per board per date</p>
            </div>

            {/* Start Date */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Start Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-2 py-1 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
              {/* <p className="text-xs text-gray-500 mt-1">Date format: YYYY-MM-DD (IST)</p> */}
            </div>

            {/* End Date */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                End Date (Optional)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-2 py-1 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-500 mt-1">Leave empty to use start date</p>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-0">
              <button
                onClick={handleGrantAccess}
                disabled={loading}
                className="flex-1 bg-blue-500 hover:bg-blue-600 disabled:bg-blue-300 text-white text-sm font-semibold px-4 py-2 rounded-lg shadow-lg"
              >
                {loading ? "Granting..." : "Grant Access"}
              </button>
              <button
                onClick={() => navigate("/mr-access")}
                className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 text-sm font-semibold px-4 py-2 rounded-lg shadow-lg"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

