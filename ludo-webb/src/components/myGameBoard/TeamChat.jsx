import { useState, useEffect, useRef } from "react";
import {
  FaPaperPlane,
  FaTimes,
  FaExclamationTriangle,
  FaUsers,
  FaGlobe,
  FaExpandAlt, // ✅ NEW: Expand icon
  FaCompressAlt, // ✅ NEW: Collapse icon
} from "react-icons/fa";
 
const TeamChat = ({
  socket,
  boardId,
  playerId,
  playerName,
  teamId,
  teamName,
  onClose,
  onExpandChange,
}) => {
  const [activeTab, setActiveTab] = useState("team");
  const [teamMessages, setTeamMessages] = useState([]);
  const [boardMessages, setBoardMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [showProfanityModal, setShowProfanityModal] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false); // ✅ NEW: Expand state
  const messagesEndRef = useRef(null);
  const hasLoadedBoardHistory = useRef(false);
 
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
 
  useEffect(() => {
    scrollToBottom();
  }, [teamMessages, boardMessages, activeTab]);
 
  // ===== TEAM CHAT LOGIC =====
  useEffect(() => {
    if (!socket || !boardId || !teamId) return;
 
    socket.emit("getTeamChatHistory", { boardId, teamId }, (ack) => {
      if (ack?.ok && Array.isArray(ack.data)) {
        setTeamMessages(ack.data);
      }
    });
 
    const handleNewTeamMessage = (data) => {
      if (data?.success && data?.data) {
        setTeamMessages((prev) => [...prev, data.data]);
      }
    };
 
    socket.on("newTeamChat", handleNewTeamMessage);
 
    return () => {
      socket.off("newTeamChat", handleNewTeamMessage);
    };
  }, [socket, boardId, teamId]);
 
  // ===== BOARD CHAT LOGIC =====
  useEffect(() => {
    if (!socket || !boardId) return;
 
    const handleNewBoardMessage = (data) => {
      if (data?.success && data?.data) {
        setBoardMessages((prev) => [...prev, data.data]);
      }
    };
 
    socket.on("newBoardChat", handleNewBoardMessage);
 
    return () => {
      socket.off("newBoardChat", handleNewBoardMessage);
    };
  }, [socket, boardId]);
 
  useEffect(() => {
    if (!socket || !boardId || activeTab !== "board") return;
    if (hasLoadedBoardHistory.current) return;
 
    socket.emit("getBoardChatHistory", { boardId }, (ack) => {
      if (ack?.ok && Array.isArray(ack.data)) {
        setBoardMessages(ack.data);
        hasLoadedBoardHistory.current = true;
      }
    });
  }, [socket, boardId, activeTab]);
 
  const handleSend = () => {
    if (!inputMessage.trim() || sending) return;
 
    setSending(true);
 
    if (activeTab === "team") {
      socket.emit(
        "sendTeamChat",
        { boardId, teamId, playerId, playerName, message: inputMessage.trim() },
        (ack) => handleSendResponse(ack)
      );
    } else {
      socket.emit(
        "sendBoardChat",
        {
          boardId,
          playerId,
          playerName,
          teamName,
          message: inputMessage.trim(),
        },
        (ack) => handleSendResponse(ack)
      );
    }
  };
 
  const handleSendResponse = (ack) => {
    setSending(false);
    if (ack?.ok) {
      setInputMessage("");
    } else {
      if (
        ack?.msg?.toLowerCase().includes("inappropriate") ||
        ack?.msg?.toLowerCase().includes("prohibited")
      ) {
        setShowProfanityModal(true);
      } else {
        alert(ack?.msg || "Failed to send message");
      }
    }
  };
 
  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };
 
  const isSameDay = (d1, d2) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };
 
  const formatDayLabel = (date) => {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
 
    if (isSameDay(date, today)) return "Today";
    if (isSameDay(date, yesterday)) return "Yesterday";
 
    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };
 
  const currentMessages = activeTab === "team" ? teamMessages : boardMessages;
 
    useEffect(() => {
    onExpandChange?.(isExpanded);
  }, [isExpanded, onExpandChange]);
 
  return (
    <>
      {/* Profanity Modal */}
       {showProfanityModal && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-gradient-to-r from-[#1c3a82] to-[#000078] rounded-xl shadow-2xl p-6 max-w-sm mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                <FaExclamationTriangle className="text-red-600 text-2xl" />
              </div>
              <h3 className="text-lg font-bold text-white">
                Inappropriate Language
              </h3>
            </div>
            <p className="text-white text-sm mb-6">
              Your message contains inappropriate language and cannot be sent.
              Please keep the chat respectful.
            </p>
            <button
              onClick={() => setShowProfanityModal(false)}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold py-2.5 rounded-lg transition-colors"
            >
              I Understand
            </button>
          </div>
        </div>
      )}
 
      {/* Chat Window */}
      <div
        className={`fixed bg-white rounded-lg shadow-2xl flex flex-col z-[9999] border-3 border-[#6633ff]/70
 transition-all duration-300 ${
   isExpanded
     ? "bottom-18 right-4 w-80 h-96" // ✅ Fullscreen
     : "top-0 left-0 right-0 h-[23vh] sm:h-[45vh] md:h-[50vh]" // ✅ Responsive height from top
 }`}
      >
        {/* Header */}
        {/* <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 py-0 rounded-t-lg flex justify-between items-center">
          <h3 className="font-bold text-xs">
            {activeTab === "team" ? "Team Chat" : "Board Chat"}
          </h3>
        </div> */}
 
        {/* Tab Switcher */}
        <div
          className="flex border-b border-purple-300
bg-gradient-to-r from-[#6600cc] via-[#9966ff] to-[#6633ff] text-white"
        >
          <button
            onClick={() => setActiveTab("team")}
            className={`flex-1 flex items-center justify-center gap-2 py-1 text-sm font-semibold transition-all ${
              activeTab === "team"
                ? "bg-white/20 border-b-2 border-white"
                : "opacity-80 hover:opacity-100"
            }`}
          >
            <FaUsers size={14} />
            Team
          </button>
 
          <button
            onClick={() => setActiveTab("board")}
            className={`flex-1 flex items-center justify-center gap-2 py-1 text-sm font-semibold transition-all ${
              activeTab === "board"
                ? "bg-white/20 border-b-2 border-white"
                : "opacity-80 hover:opacity-100"
            }`}
          >
            <FaGlobe size={14} />
            My Board
          </button>
 
          <div className="flex items-center gap-1 pr-1">
            {/* ✅ NEW: Expand/Collapse Button */}
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="hover:bg-white/30 rounded-full p-1 transition"
            >
              {isExpanded ? (
                <FaCompressAlt size={13} />
              ) : (
                <FaExpandAlt size={13} />
              )}
            </button>
 
            <button
              onClick={() => {
                hasLoadedBoardHistory.current = false;
                onClose();
              }}
              className="hover:bg-white/30 rounded-full p-1 transition"
            >
              <FaTimes size={15} />
            </button>
          </div>
        </div>
 
        {/* Messages */}
        <div
          className="flex-1 overflow-y-auto p-3 space-y-2
bg-gradient-to-r from-[#e6d9ff] via-[#f0eaff] to-[#e2d6ff]"
        >
          {currentMessages.length === 0 ? (
            <div className="flex items-center justify-center h-full text-gray-400 text-sm">
              No messages yet. Start chatting!
            </div>
          ) : (
            (() => {
              const elements = [];
              let lastDateLabel = null;
 
              currentMessages.forEach((msg, index) => {
                const msgDate = new Date(msg.createdAt);
                const label = formatDayLabel(msgDate);
 
                if (label !== lastDateLabel) {
                  lastDateLabel = label;
                  elements.push(
                    <div
                      key={`date-${label}-${index}`}
                      className="flex items-center justify-center my-2"
                    >
                      <span className="px-3 py-1 rounded-full bg-gray-200 text-[10px] font-semibold text-gray-600">
                        {label}
                      </span>
                    </div>
                  );
                }
 
                const isMe = msg.playerId === playerId;
 
                elements.push(
                  <div
                    key={`${msg.id}-${index}`}
                    className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[75%] px-2 py-1 ${
                        isMe
                          ? "text-right text-gray-800"
                          : "text-left text-gray-800"
                      }`}
                    >
                      {/* 🔹 HEADER LINE: NAME | TIME | TEAM */}
                      <div
                        className={`flex items-center gap-2 text-[11px] ${
                          isMe ? "justify-end text-gray-500" : "text-gray-500"
                        }`}
                      >
                        <span
                          className={`font-semibold ${
                            isMe ? "text-purple-600" : "text-blue-600"
                          }`}
                        >
                          {isMe ? "You" : msg.playerName}
                        </span>
 
                        <span>
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
 
                        {activeTab === "board" && msg.teamName && !isMe && (
                          <span className="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-600 text-[9px] font-medium">
                            {msg.teamName}
                          </span>
                        )}
                      </div>
 
                      {/* 🔹 MESSAGE */}
                      <div className="text-sm mt-0.5 break-words">
                        {msg.message}
                      </div>
                    </div>
                  </div>
                );
              });
 
              return elements;
            })()
          )}
          <div ref={messagesEndRef} />
        </div>
 
        {/* Input */}
        <div
          className="p-2 border-t border-purple-200
bg-gradient-to-r from-[#f1ebff] via-[#f6f2ff] to-[#ede7ff] rounded-b-lg"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={`Message ${
                activeTab === "team" ? "team" : "board"
              }...`}
              className="flex-1 px-3 py-1.5 border border-purple-300 rounded-lg
bg-white/90 text-sm
focus:outline-none focus:ring-2 focus:ring-purple-500"
              disabled={sending}
              maxLength={500}
            />
            <button
              onClick={handleSend}
              disabled={!inputMessage.trim() || sending}
              className="bg-gradient-to-r from-[#6600cc] to-[#6633ff]
text-white px-4 py-2 rounded-lg
hover:brightness-110 disabled:bg-gray-300 disabled:cursor-not-allowed transition"
            >
              <FaPaperPlane />
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
 
export default TeamChat;
 
 
 