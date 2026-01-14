import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { MdArrowBack } from "react-icons/md";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";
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

export default function MrAccessManagement() {
  const [user, setUser] = useState(null);
  const [mrs, setMrs] = useState([]);
  const [loadingMrs, setLoadingMrs] = useState(false);
  const [mrAccessRecords, setMrAccessRecords] = useState([]);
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

      // Fetch MR access records
      try {
        const response = await axios.get(
          `${BASE_URL}/api/active-player/history?flmId=${user.id}`
        );
        if (response.data?.success) {
          const activeRecords = response.data.data?.filter(
            record => record.playerRole === 'MR' && 
            (record.endTime === null || new Date(record.endTime) > new Date())
          ) || [];
          setMrAccessRecords(activeRecords);
        }
      } catch (err) {
        console.error("Error fetching MR access records:", err);
      }

    };

    loadData();
  }, [user]);

  const fetchMrs = async () => {
    try {
      if (!user) return;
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
  };

  const fetchMrAccessRecords = async () => {
    try {
      if (!user) return;
      const response = await axios.get(
        `${BASE_URL}/api/active-player/history?flmId=${user.id}`
      );
      if (response.data?.success) {
        const activeRecords = response.data.data?.filter(
          record => record.playerRole === 'MR' && 
          (record.endTime === null || new Date(record.endTime) > new Date())
        ) || [];
        setMrAccessRecords(activeRecords);
      }
    } catch (err) {
      console.error("Error fetching MR access records:", err);
    }
  };


  const handleRevokeAccess = async (mrId, boardId) => {
    try {
      const response = await axios.post(
        `${BASE_URL}/api/flm/${user.id}/mrs/revoke-access`,
        { mrId, boardId }
      );

      if (response.data?.success) {
        toast.success(response.data.message || "Access revoked successfully");
        fetchMrAccessRecords();
      } else {
        toast.error(response.data?.message || "Failed to revoke access");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Error revoking access");
      console.error("Error revoking access:", err);
    }
  };

  const confirmRevokeAccess = (mrId, boardId) => {
    const toastId = `confirm-revoke-${mrId}-${boardId}`;
    toast((t) => (
      <div className="text-[11px] text-left space-y-2">
        <p>Revoke access for MR {mrId} on board {boardId}?</p>
        <div className="flex gap-2 justify-end">
          <button
            onClick={() => {
              toast.dismiss(t.id);
              handleRevokeAccess(mrId, boardId);
            }}
            className="px-2 py-1 rounded bg-red-600 text-white text-[11px]"
          >
            Confirm
          </button>
          <button
            onClick={() => toast.dismiss(t.id)}
            className="px-2 py-1 rounded bg-gray-200 text-gray-800 text-[11px]"
          >
            Cancel
          </button>
        </div>
      </div>
    ), {
      id: toastId,
      duration: 4000,
    });
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-green-50 via-yellow-50 to-blue-50 px-4 py-4 pb-20">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center mb-4 gap-3">
  {/* Back Button */}
  <button
    onClick={() => navigate("/home")}
    className="text-blue-600 hover:text-blue-800 font-semibold text-sm"
    aria-label="Go back"
  >
    <MdArrowBack size={20} />
  </button>

  {/* Title */}
  <h1 className="text-lg font-bold text-gray-800">
    MR Access
  </h1>

  {/* Grant Access */}
  <button
    onClick={() => navigate("/grant-mr-access")}
    className="
      ml-auto
      bg-blue-500 hover:bg-blue-600
      text-white text-xs
      px-3 py-1.5
      rounded-full
      font-semibold
      shadow-lg
    "
  >
    Grant Access
  </button>
</div>


        {/* MR List */}
        <div className="bg-white rounded-xl shadow-md px-1 py-2 border border-blue-200">
          {loadingMrs ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
              <p className="text-gray-400 text-sm mt-2">Loading MRs...</p>
            </div>
          ) : mrs.length === 0 ? (
            <p className="text-gray-400 text-sm text-center py-8">No MRs found</p>
          ) : (
            <div className="space-y-0">
              {mrs.map((mr) => {
                const activeAccess = mrAccessRecords.filter(
                  record => record.playerId === mr.mrId
                );
                
                return (
                  <div
                    key={mr.mrId}
                    className="bg-gray-50 rounded-lg px-2 py-2 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-gray-800">{mr.mrName}</p>
                        <p className="text-xs text-gray-600">{mr.mrId}</p>
                      </div>
                      {/* <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-500">
                          {mr.status === "Active" ? "Active" : "Inactive"}
                        </span>
                      </div> */}
                    </div>
                    
                    {activeAccess.length > 0 && (
                      <div className="mt-1 space-y-1 border-t pt-1">
                        <p className="text-xs font-medium text-gray-700">Active Access:</p>
                        {activeAccess.map((access) => (
                          <div
                            key={access.id}
                            className="flex items-center justify-between bg-white rounded px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-medium">Board {access.boardId}</span>
                              <span className="text-gray-500 ml-2">
                                {formatISTDate(access.startTime)} - {access.endTime ? formatISTDate(access.endTime) : "Ongoing"}
                              </span>
                            </div>
                          <button
                            onClick={() => confirmRevokeAccess(access.playerId, access.boardId)}
                            className="bg-red-500 hover:bg-red-600 text-white text-xs px-2 py-1 rounded shadow-lg"
                          >
                            Revoke
                          </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

