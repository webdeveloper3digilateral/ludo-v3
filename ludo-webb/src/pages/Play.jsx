import { useState, useRef, useCallback } from "react";
import GameBoard from "./MyGameBoard";
import OtherGameBoard from "./OtherGameBoard";

const Play = () => {
  const [activeTab, setActiveTab] = useState("myGame");
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [pendingTab, setPendingTab] = useState(null);
  const [boardId, setBoardId] = useState(null); // ✅ Add state for boardId
  
  const gameStateRef = useRef({
    isInGame: false,
    handleLeave: null,
  });

  // ✅ Updated callback to receive boardId as well
  const setGameState = useCallback((isInGame, handleLeaveFn, currentBoardId) => {
    gameStateRef.current.isInGame = isInGame;
    gameStateRef.current.handleLeave = handleLeaveFn;
    setBoardId(currentBoardId); // Store boardId in state
  }, []);

  // Handle tab change with leave confirmation
  const handleTabChange = (newTab) => {
    if (newTab === activeTab) return;
    
    // If currently on myGame tab and user is in game, show leave modal
    if (activeTab === "myGame" && gameStateRef.current.isInGame) {
      setPendingTab(newTab);
      setShowLeaveModal(true);
    } else {
      setActiveTab(newTab);
    }
  };

  // Handle stay in game
  const handleStay = () => {
    setShowLeaveModal(false);
    setPendingTab(null);
  };

  // Handle leave game
  const handleLeave = () => {
    // Call the leave handler from MyGameBoard
    if (gameStateRef.current.handleLeave) {
      gameStateRef.current.handleLeave();
    }
    setShowLeaveModal(false);
    
    // Switch to pending tab
    if (pendingTab) {
      setActiveTab(pendingTab);
      setPendingTab(null);
    }
  };

  return (
   <div className="h-screen bg-black p-1.5 pb-20 w-full overflow-hidden max-w-full flex flex-col">
      {/* Full Width Compact Tab Navigation */}
      <div className="w-full bg-linear-to-r from-[#bbbbbc] to-[#ffffff] rounded-full border-5 border-gray-200 shadow-sm sticky top-0 z-20 mb-2">
        <div className="flex">
          <button
            onClick={() => handleTabChange("myGame")}
            role="tab"
            aria-selected={activeTab === "myGame"}
            className={`flex-1 p-1 text-sm font-medium transition-colors duration-200 ${
              activeTab === "myGame"
                ? "bg-linear-to-r from-[#000428] to-[#004e92] text-white rounded-xl"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
            }`}
          >
            {/* ✅ Use dynamic boardId instead of hardcoded #28 */}
            {boardId ? `My Board: #${boardId}` : "My Board"}
          </button>
          {/* <button
            onClick={() => handleTabChange("otherGames")}
            role="tab"
            aria-selected={activeTab === "otherGames"}
            className={`flex-1 p-1 text-sm font-medium transition-colors duration-200 ${
              activeTab === "otherGames"
                ? "bg-linear-to-r from-[#000428] to-[#004e92] text-white rounded-xl"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
            }`}
          >
            Other Boards
          </button> */}
        </div>
      </div>

{/* Maximized Game Board Area - Zero Padding */}
      <div className="w-full bg-black flex-1 min-h-0 overflow-hidden">
        <div className="w-full max-w-6xl mx-auto bg-black h-full">
          {/* Minimal Game Board Container */}
          <div className="bg-black h-full">
            <div role="tabpanel" className="bg-black h-full">
              {activeTab === "myGame" ? (
                <GameBoard setGameState={setGameState} />
              ) : (
                <OtherGameBoard />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Leave Game Modal */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-gradient-to-r from-[#1c3a82] to-[#000078] rounded-2xl shadow-2xl p-6 max-w-sm w-11/12 mx-4 animate-scale-in">
            {/* Icon */}
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
                <svg
                  className="w-8 h-8 text-red-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>
            </div>

            {/* Title */}
            <h3 className="text-xl font-bold text-white text-center mb-2">
              Leave Game?
            </h3>

            {/* Message */}
            {/* <p className="text-white text-center mb-6">
              Are you sure you want to leave this game?
            </p> */}

            {/* Buttons */}
            <div className="flex gap-3">
              {/* Yes Button - Smaller */}
              <button
                onClick={handleLeave}
                className="flex-1 px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-medium rounded-lg transition-colors"
              >
                Yes, Leave
              </button>

              {/* No Button - Bigger & Highlighted */}
              <button
                onClick={handleStay}
                className="flex-[1.5] px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold rounded-lg shadow-lg transform hover:scale-105 transition-all"
              >
                No, Stay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Play;
