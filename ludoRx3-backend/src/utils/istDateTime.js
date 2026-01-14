// Helper functions for IST (Indian Standard Time) datetime conversion
// Always converts to IST (UTC+5:30) regardless of server timezone

/**
 * Get current IST datetime
 * @returns {Date} Date object representing current IST time
 */
export const getISTDateTime = () => {
  const now = new Date();
  // IST is UTC+5:30 (5 hours 30 minutes = 5.5 hours)
  const istOffset = 5.5 * 60 * 60 * 1000; // 5.5 hours in milliseconds
  // Get UTC time and add IST offset
  const utcTime = now.getTime();
  const istTime = new Date(utcTime + istOffset);
  return istTime;
};

/**
 * Format IST datetime for SQL (YYYY-MM-DD HH:MM:SS)
 * Always returns IST time regardless of server timezone
 * @param {Date|null} date - Optional date object, defaults to current IST time
 * @returns {string} Formatted datetime string in IST
 */
export const formatISTDateTimeForSQL = (date = null) => {
  const istDate = date || getISTDateTime();
  // Use UTC methods because we've already converted to IST
  const year = istDate.getUTCFullYear();
  const month = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(istDate.getUTCDate()).padStart(2, "0");
  const hours = String(istDate.getUTCHours()).padStart(2, "0");
  const minutes = String(istDate.getUTCMinutes()).padStart(2, "0");
  const seconds = String(istDate.getUTCSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};

/**
 * Format IST date for SQL (YYYY-MM-DD)
 * Always returns IST date regardless of server timezone
 * @param {Date|null} date - Optional date object, defaults to current IST time
 * @returns {string} Formatted date string in IST
 */
export const formatISTDateForSQL = (date = null) => {
  const istDate = date || getISTDateTime();
  // Use UTC methods because we've already converted to IST
  const year = istDate.getUTCFullYear();
  const month = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(istDate.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

/**
 * Format IST time for SQL (HH:MM:SS)
 * Always returns IST time regardless of server timezone
 * @param {Date|null} date - Optional date object, defaults to current IST time
 * @returns {string} Formatted time string in IST
 */
export const formatISTTimeForSQL = (date = null) => {
  const istDate = date || getISTDateTime();
  // Use UTC methods because we've already converted to IST
  const hours = String(istDate.getUTCHours()).padStart(2, "0");
  const minutes = String(istDate.getUTCMinutes()).padStart(2, "0");
  const seconds = String(istDate.getUTCSeconds()).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
};

/**
 * Convert a date string to start of day in IST (00:00:00)
 * @param {string} dateString - Date string (e.g., "2024-01-12" or "2024-01-12T10:30:00")
 * @returns {string} Formatted datetime string for start of day in IST (YYYY-MM-DD 00:00:00)
 */
export const getStartOfDayIST = (dateString) => {
  if (!dateString) return null;
  
  // Try to parse as date string
  let date;
  
  // If it's a simple date string like "2024-01-12", parse it directly
  if (typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    // Parse as YYYY-MM-DD and create date in IST context
    const [year, month, day] = dateString.split('-').map(Number);
    // Create date object - this will be in local timezone (IST)
    date = new Date(year, month - 1, day);
  } else {
    // Try parsing as general date string
    date = new Date(dateString);
  }
  
  if (isNaN(date.getTime())) {
    throw new Error("Invalid date string");
  }

  // Get the date components - using local time methods to get IST values
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  
  // Return start of day (00:00:00) in IST
  return `${year}-${month}-${day} 00:00:00`;
};

/**
 * Convert a date string to end of day in IST (23:59:59)
 * @param {string} dateString - Date string (e.g., "2024-01-12" or "2024-01-12T10:30:00")
 * @returns {string} Formatted datetime string for end of day in IST (YYYY-MM-DD 23:59:59)
 */
export const getEndOfDayIST = (dateString) => {
  if (!dateString) return null;
  
  // Try to parse as date string
  let date;
  
  // If it's a simple date string like "2024-01-12", parse it directly
  if (typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    // Parse as YYYY-MM-DD and create date in IST context
    const [year, month, day] = dateString.split('-').map(Number);
    // Create date object - this will be in local timezone (IST)
    date = new Date(year, month - 1, day);
  } else {
    // Try parsing as general date string
    date = new Date(dateString);
  }
  
  if (isNaN(date.getTime())) {
    throw new Error("Invalid date string");
  }

  // Get the date components - using local time methods to get IST values
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  
  // Return end of day (23:59:59) in IST
  return `${year}-${month}-${day} 23:59:59`;
};

/**
 * Calculate isCurrentlyActive based on startTime and endTime
 * Returns 1 if startTime <= NOW() AND (endTime IS NULL OR endTime > NOW()), else NULL
 * @param {string} startTimeSQL - Start time in SQL format (YYYY-MM-DD HH:MM:SS)
 * @param {string|null} endTimeSQL - End time in SQL format or null
 * @returns {number|null} 1 if active, NULL if not active
 */
export const calculateIsCurrentlyActive = (startTimeSQL, endTimeSQL) => {
  const now = new Date();
  const startTime = new Date(startTimeSQL);
  
  // Check if startTime has passed
  if (startTime > now) {
    return null; // Not started yet
  }
  
  // Check if endTime is null (no expiration) or in the future
  if (endTimeSQL === null || endTimeSQL === undefined) {
    return 1; // Active, no expiration
  }
  
  const endTime = new Date(endTimeSQL);
  if (endTime > now) {
    return 1; // Active, endTime is in future
  }
  
  return null; // Expired
};

