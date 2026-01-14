process.env.TZ = "Asia/Kolkata";
import dotenv from "dotenv";
dotenv.config(); // ← Move this BEFORE app setup
import webpush from 'web-push';
import db from "./src/config/db.js";
import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import uploadRoutes from "./src/routes/uploadRoutes.js";
import authRoutes from "./src/routes/authRoutes.js";
import adminRoutes from "./src/routes/adminRoutes.js";
import flmRoutes from "./src/routes/flmRoutes.js";
import mrRoutes from "./src/routes/mrRoutes.js";
import NotificationRoute from "./src/routes/notifications.js";
import activePlayerRoutes from "./src/routes/activePlayerRoutes.js";
import { startInactivityCheck } from "./src/utils/inactivityCheck.js";
import { setSocketInstance } from "./src/utils/socketInstance.js";
import gameSocket from "./src/sockets/gameSocket.js";
import { startExpiredBoardsCron } from "./src/utils/cronJobs.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import profileImageRoute from './src/routes/profileImageRoutes.js';
 
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
 
// ✅ Configure VAPID
webpush.setVapidDetails(
  'mailto:shivrajmahi123@gmail.com',
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);
 
// ✅ Create and export subscriptions Map
export const subscriptions = new Map();
console.log('✅ Subscriptions Map created');
 
const app = express();
 
app.use(cors());
 
// 2. Body parsing middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
 
// 3. Static files
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/profileImage", express.static(path.join(__dirname, "profileImage")));
 
// 4. Socket.io setup
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: true,
    credentials: true,
    methods: ["GET", "POST"]
  },
});
 
// ✅ Add push subscription handler BEFORE gameSocket
io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);
 
  // ✅ Handle push subscription registration
  socket.on('savePushSubscription', ({ subscription, boardId }) => {
    console.log('💾 [Push] Saving subscription for board:', boardId, 'socket:', socket.id);
   
    if (!subscriptions.has(boardId)) {
      subscriptions.set(boardId, []);
    }
   
    const boardSubs = subscriptions.get(boardId);
   
    // Avoid duplicates
    const exists = boardSubs.some(sub => sub.socketId === socket.id);
    if (!exists) {
      boardSubs.push({
        subscription,
        socketId: socket.id,
        userId: socket.userId
      });
      console.log('✅ [Push] Saved! Total for board', boardId + ':', boardSubs.length);
    } else {
      console.log('⚠️ [Push] Already exists for this socket');
    }
   
    console.log('📊 [Push] All boards:', Array.from(subscriptions.keys()));
  });
 
  // ✅ Clean up on disconnect
  socket.on('disconnect', () => {
    console.log('Socket disconnected:', socket.id);
   
    // Remove subscriptions for this socket
    for (const [boardId, subs] of subscriptions.entries()) {
      const filtered = subs.filter(sub => sub.socketId !== socket.id);
      if (filtered.length === 0) {
        subscriptions.delete(boardId);
        console.log('🗑️ [Push] Removed all subscriptions for board:', boardId);
      } else if (filtered.length !== subs.length) {
        subscriptions.set(boardId, filtered);
        console.log('🗑️ [Push] Removed subscription for socket:', socket.id);
      }
    }
  });
});
 
// ✅ Now initialize gameSocket (your existing socket handlers)
gameSocket(io);
 
// Initialize socket instance for use in controllers
setSocketInstance(io);
 
const PORT = process.env.PORT || 4451;
 
app.get("/", (_req, res) => {
  res.send("Ludo-Backend is running...");
});
 
// 5. Routes
app.use("/api/upload", uploadRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/flm", flmRoutes);
app.use("/api/mr", mrRoutes);
app.use("/api/active-player", activePlayerRoutes);
app.use("/profile", profileImageRoute);
app.use("/api/notifications", NotificationRoute);
 
try {
  const [rows] = await db.execute("SELECT NOW() AS currentTime");
  console.info("✅ MySQL connected | ⏰ DB Time:", rows[0].currentTime);
 
  startExpiredBoardsCron();
  // startExpiredActivePlayersCron();
    // Start inactivity check (runs every 2 minutes)
  startInactivityCheck(io);
 
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.info(`🚀 Server running at http://localhost:${PORT}`);
  });
} catch (err) {
  console.error("❌ MYSQL DB connection error:", err.message);
  process.exit(1);
}
 
 
// process.env.TZ = "Asia/Kolkata";
// import dotenv from "dotenv";
// import db from "./src/config/db.js";
// import express from "express";
// import cors from "cors";
// import { createServer } from "node:http";
// import { Server } from "socket.io";
// import uploadRoutes from "./src/routes/uploadRoutes.js";
// import authRoutes from "./src/routes/authRoutes.js";
// import adminRoutes from "./src/routes/adminRoutes.js";
// import flmRoutes from "./src/routes/flmRoutes.js";
// import mrRoutes from "./src/routes/mrRoutes.js";
// import activePlayerRoutes from "./src/routes/activePlayerRoutes.js";
// import gameSocket from "./src/sockets/gameSocket.js";
// import { startExpiredBoardsCron, startExpiredActivePlayersCron } from "./src/utils/cronJobs.js";
// import { startInactivityCheck } from "./src/utils/inactivityCheck.js";
// import { setSocketInstance } from "./src/utils/socketInstance.js";
// import path from "node:path";
// import { fileURLToPath } from "node:url";
// import profileImageRoute from './src/routes/profileImageRoutes.js';
// import NotificationRoute from "./src/routes/notifications.js";
 
 
// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// const app = express();
// app.use(cors());
// dotenv.config();
// app.use(express.json());
// const httpServer = createServer(app);
// const io = new Server(httpServer, {
//   cors: {
//     origin: true,
//   },
// });

// gameSocket(io);

// // Initialize socket instance for use in controllers
// setSocketInstance(io);

// const PORT = process.env.PORT || 4500;

// app.get("/", (_req, res) => {
//   res.send("Ludo-Backend is running...");
// });

// // Configure body parsing - skip for multipart/form-data (handled by multer)
// app.use((req, res, next) => {
//   const contentType = req.headers["content-type"] || "";
//   if (contentType.includes("multipart/form-data")) {
//     // Skip body parsing for multipart - let multer handle it
//     return next();
//   }
//   // Parse JSON and URL-encoded bodies
//   express.json()(req, res, () => {
//     express.urlencoded({ extended: true })(req, res, next);
//   });
// });

// // Serve static files (prescription images)
// app.use("/uploads", express.static(path.join(__dirname, "uploads")));
// // app.use("/uploads/prescriptions", express.static(path.join(__dirname, "prescriptions")));
// app.use("/profileImage", express.static(path.join(__dirname, "profileImage")));
 
// app.use("/api/upload", uploadRoutes);
// app.use("/api/auth", authRoutes);
// app.use("/api/admin", adminRoutes);
// app.use("/api/flm", flmRoutes);
// app.use("/api/mr", mrRoutes);
// app.use("/api/active-player", activePlayerRoutes);
// app.use("/profile", profileImageRoute);
// app.use("/api/notifications", NotificationRoute);
 
 


// try {
//   // Just test once
//   const [rows] = await db.execute("SELECT NOW() AS currentTime");
//   console.info("✅ MySQL connected | ⏰ DB Time:", rows[0].currentTime);

//   // Start cron jobs
//   startExpiredBoardsCron();
//   startExpiredActivePlayersCron();
  
//   // Start inactivity check (runs every 2 minutes)
//   startInactivityCheck(io);

//   httpServer.listen(PORT, "0.0.0.0", () => {
//     console.info(`🚀 Server running at http://localhost:${PORT}`);
//   });
// } catch (err) {
//   console.error("❌ MYSQL DB connection error:", err.message);
//   process.exit(1);
// }
 