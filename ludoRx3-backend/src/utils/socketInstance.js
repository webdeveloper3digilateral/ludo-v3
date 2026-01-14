// Store Socket.IO instance for use in controllers
let ioInstance = null;

/**
 * Initialize the Socket.IO instance
 * @param {Server} io - Socket.IO server instance
 */
export const setSocketInstance = (io) => {
  ioInstance = io;
};

/**
 * Get the Socket.IO instance
 * @returns {Server|null} Socket.IO server instance or null if not initialized
 */
export const getSocketInstance = () => {
  return ioInstance;
};

