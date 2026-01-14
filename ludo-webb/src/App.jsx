import { BrowserRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import Play from "./pages/Play";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Leaderboard from "./pages/LeaderBoard";
import Upload from "./pages/Upload";
import Actions from "./pages/Actions";
import Rejected from "./pages/Rejected";
import BottomTabs from "./components/BottomTabs";
import Profile from "./pages/Profile";
import ProfilePage from "./pages/ProfilePage";
import MrAccessManagement from "./pages/MrAccessManagement";
import GrantMrAccess from "./pages/GrantMrAccess";
import { GameNavigationProvider, useGameNavigation } from "./utils/GameNavigationContext";
import Notification from "./pages/Notification";
import { Splash } from "./pages/Splash";
 
 
const Layout = () => {
  const location = useLocation();
  const hideTabs = location.pathname === "/";

  return !hideTabs && <BottomTabs />;
};

// Global Leave Modal Component
const GlobalLeaveModal = () => {
  const navigate = useNavigate();
  const { 
    showLeaveModal, 
    setShowLeaveModal, 
    handleLeave, 
    pendingNavigation, 
    setPendingNavigation,
    setIsInGame 
  } = useGameNavigation();

  if (!showLeaveModal) return null;

  const onStay = () => {
    setShowLeaveModal(false);
    setPendingNavigation(null);
  };

  const onLeave = () => {
    // Call the leave handler from MyGameBoard
    if (handleLeave) {
      handleLeave();
    }
    setIsInGame(false);
    setShowLeaveModal(false);
    
    // Navigate to pending path
    if (pendingNavigation) {
      navigate(pendingNavigation);
      setPendingNavigation(null);
    }
  };

  return (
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
            onClick={onLeave}
            className="flex-1 px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-medium rounded-lg transition-colors"
          >
            Yes, Leave
          </button>

          {/* No Button - Bigger & Highlighted */}
          <button
            onClick={onStay}
            className="flex-[1.5] px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold rounded-lg shadow-lg transform hover:scale-105 transition-all"
          >
            No, Stay
          </button>
        </div>
      </div>
    </div>
  );
};

const AppContent = () => (
  <>
    <Routes>
      <Route path="/" element={<Splash />} />
      <Route path="/login" element={<Login />} />
      <Route path="/home" element={<Home />} />
      {/* <Route path="/profile" element={<Profile />} /> */}
            <Route path="/profile" element={<ProfilePage />} />
      <Route path="/play" element={<Play />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/upload" element={<Upload />} />
      <Route path="/actions" element={<Actions />} />
      <Route path="/rejected" element={<Rejected />} />
      <Route path="/mr-access" element={<MrAccessManagement />} />
      <Route path="/grant-mr-access" element={<GrantMrAccess />} />
      <Route path="/notifications" element={<Notification/>}/>
 
    </Routes>

    <Layout />
    <GlobalLeaveModal />
  </>
);

const App = () => (
  <BrowserRouter>
    <GameNavigationProvider>
      <AppContent />
    </GameNavigationProvider>
  </BrowserRouter>
);

export default App;
