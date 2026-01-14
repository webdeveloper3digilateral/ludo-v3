import { createContext, useContext, useState, useCallback } from "react";

const GameNavigationContext = createContext({
  isInGame: false,
  setIsInGame: () => {},
  handleLeave: null,
  setHandleLeave: () => {},
  showLeaveModal: false,
  setShowLeaveModal: () => {},
  pendingNavigation: null,
  setPendingNavigation: () => {},
});

export const GameNavigationProvider = ({ children }) => {
  const [isInGame, setIsInGame] = useState(false);
  const [handleLeave, setHandleLeave] = useState(null);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState(null);

  const value = {
    isInGame,
    setIsInGame,
    handleLeave,
    setHandleLeave: useCallback((fn) => setHandleLeave(() => fn), []),
    showLeaveModal,
    setShowLeaveModal,
    pendingNavigation,
    setPendingNavigation,
  };

  return (
    <GameNavigationContext.Provider value={value}>
      {children}
    </GameNavigationContext.Provider>
  );
};

export const useGameNavigation = () => useContext(GameNavigationContext);

export default GameNavigationContext;

