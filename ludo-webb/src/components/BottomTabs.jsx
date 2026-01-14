// import { useMemo } from "react";
// import { NavLink, useLocation } from "react-router-dom";
// import { IoHomeSharp, IoTrophy, IoCloudUpload } from "react-icons/io5";
// import { FaFilePrescription } from "react-icons/fa6";
// import { FaFileAlt } from "react-icons/fa";
// import { FaDice } from "react-icons/fa";
// import { useGameNavigation } from "../utils/GameNavigationContext";

// const BottomTabs = () => {
//   const location = useLocation();
//   const { isInGame, setShowLeaveModal, setPendingNavigation } = useGameNavigation();

//   const role = useMemo(() => {
//     try {
//       const storedUser =
//         typeof globalThis.window !== "undefined"
//           ? globalThis.localStorage.getItem("user")
//           : null;
//       const parsed = storedUser ? JSON.parse(storedUser) : null;
//       return parsed?.role ?? null;
//     } catch {
//       return null;
//     }
//   }, []);

//   const roleLower = role?.toLowerCase();
//   const isManager = ["flm", "slm", "tlm"].includes(roleLower);
//   const isMR = roleLower === "mr";

//   const tabs = [
//     { path: "/home", icon: IoHomeSharp, label: "Home" },
//     { path: "/play", icon: FaDice, label: "Play" },
//     { path: "/leaderboard", icon: IoTrophy, label: "Leaderboard" },
//   ];

//   if (isManager) {
//     // Managers (FLM/SLM/TLM) see Review tab
//     tabs.push({
//       path: "/actions",
//       icon: FaFileAlt,
//       label: "Review",
//     });
//   } else if (isMR) {
//     // MRs see Upload and Rejected tabs
//     tabs.push({
//       path: "/upload",
//       icon: IoCloudUpload,
//       label: "Upload",
//     });
//     tabs.push({
//       path: "/rejected",
//       icon: FaFileAlt,
//       label: "Rejected",
//     });
//   } else {
//     // Other roles (if any) see Upload tab
//     tabs.push({
//       path: "/upload",
//       icon: IoCloudUpload,
//       label: "Upload",
//     });
//   }

//   // Handle tab click - intercept navigation if user is in game
//   const handleTabClick = (e, path) => {
//     // Only intercept if user is in game AND currently on /play page AND trying to navigate away
//     if (isInGame && location.pathname === "/play" && path !== "/play") {
//       e.preventDefault();
//       setPendingNavigation(path);
//       setShowLeaveModal(true);
//     }
//     // Otherwise, let the NavLink handle navigation normally
//   };

//   return (
//     <nav className="fixed bottom-0 left-0 right-0 bg-card border-t z-9999 bg-white">
//       <div className="flex items-center justify-around h-16">
//         {tabs.map((tab) => {
//           const Icon = tab.icon;
//           return (
//             <NavLink
//               key={tab.path}
//               to={tab.path}
//               onClick={(e) => handleTabClick(e, tab.path)}
//               className={({ isActive }) =>
//                 `flex flex-col items-center justify-center gap-1 flex-1 mx-2 h-full transition-all duration-200 rounded-xl ${
//                   isActive ? "text-primary" : "text-muted-foreground"
//                 }`
//               }
//             >
//               {({ isActive }) => (
//                 <>
//                   <Icon
//                     className={`w-full h-full p-1.5 mt-2 rounded-full transition-all  ${
//                       isActive
//                         ? "bg-yellow-300/60 text-primary"
//                         : "text-muted-foreground"
//                     }`}
//                   />
//                   <span className="text-xs font-medium">{tab.label}</span>
//                 </>
//               )}
//             </NavLink>
//           );
//         })}
//       </div>
//     </nav>
//   );
// };

// export default BottomTabs;






///// updated but little issue
import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useGameNavigation } from "../utils/GameNavigationContext";
 
 
const BottomTabs = () => {
 const { isInGame, setShowLeaveModal, setPendingNavigation } = useGameNavigation();
  const [role, setRole] = useState(() => {
    try {
      const storedUser =
        typeof window !== "undefined" ? localStorage.getItem("user") : null;
      const parsed = storedUser ? JSON.parse(storedUser) : null;
      return parsed?.role ?? null;
    } catch {
      return null;
    }
  });

  // Listen for localStorage changes and re-read role
  useEffect(() => {
    const readRole = () => {
      try {
        const storedUser =
          typeof window !== "undefined" ? localStorage.getItem("user") : null;
        const parsed = storedUser ? JSON.parse(storedUser) : null;
        setRole(parsed?.role ?? null);
      } catch {
        setRole(null);
      }
    };

    // Read role on mount
    readRole();

    // Listen for storage events (when localStorage is updated from another tab/window)
    const handleStorageChange = (e) => {
      if (e.key === "user") {
        readRole();
      }
    };

    // Listen for custom event (when localStorage is updated in same tab - e.g., on login)
    const handleUserUpdate = () => {
      readRole();
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("userUpdated", handleUserUpdate);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("userUpdated", handleUserUpdate);
    };
  }, []);
 
  const location = useLocation();
 
  if (location.pathname === "/login") return null;
 
  const roleLower = role?.toLowerCase();
  const isManager = ["flm", "slm", "tlm"].includes(roleLower);
  const isMR = roleLower === "mr";
 
  const tabs = [
    { path: "/home", icon: "/icons/Asset4.png" },
    { path: "/play", icon: "/icons/Asset6.png" },
    { path: "/leaderboard", icon: "/icons/Asset5.png" },
  ];
 
  if (isManager) {
    tabs.push({ path: "/actions", icon: "/icons/Asset2.png" });
  } else if (isMR) {
    tabs.push({ path: "/upload", icon: "/icons/Asset3.png" });
    tabs.push({ path: "/rejected", icon: "/icons/Asset2.png" });
  } else {
    tabs.push({ path: "/upload", icon: "/icons/Asset3.png" });
  }
 
  tabs.push({ path: "/notifications", icon: "/icons/Asset1.png" });
 
    // Handle tab click - intercept navigation if user is in game
  const handleTabClick = (e, path) => {
    // Only intercept if user is in game AND currently on /play page AND trying to navigate away
    if (isInGame && location.pathname === "/play" && path !== "/play") {
      e.preventDefault();
      setPendingNavigation(path);
      setShowLeaveModal(true);
    }
    // Otherwise, let the NavLink handle navigation normally
  };
 
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 bg-gradient-to-br rounded-t-2xl
      from-[#1c3a82] to-[#000078] z-50"
    >
      <div className="flex items-center justify-around h-16">
        {tabs.map((tab) => (
          <NavLink
            key={tab.path}
            to={tab.path}
            onClick={(e) => handleTabClick(e, tab.path)}
            className="relative flex flex-col items-center justify-center gap-1 flex-1 h-full"
          >
            {({ isActive }) => (
              <>
                {/* Top active indicator */}
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white" />
                )}
 
                <div className="p-1 rounded-lg transition-all">
                  <img
                    src={tab.icon}
                    alt=""
                    className={`w-10 h-10 object-contain transition-all ${
                      isActive ? "scale-110" : "opacity-70"
                    }`}
                  />
                </div>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};
 
export default BottomTabs;
 
 