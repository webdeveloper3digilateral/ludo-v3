import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 50, // Increased from 10 for better multiplayer support
  queueLimit: 0,
  timezone: '+05:30',
  // Connection timeout settings to prevent hanging connections
  connectTimeout: 10000, // 10 seconds
  acquireTimeout: 10000, // 10 seconds to acquire connection from pool
});

export default db;
