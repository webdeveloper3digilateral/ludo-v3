import db from "../config/db.js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
 
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
 
// ===== UPLOAD PROFILE IMAGE =====
export const uploadProfileImage = async (req, res) => {
  try {
    const { playerId, role } = req.body;
 
    if (!playerId || !role) {
      return res.status(400).json({
        success: false,
        message: "playerId and role are required",
      });
    }
 
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }
 
    const imageName = req.file.filename;
    const table = role === "FLM" ? "flms" : "mrs";
    const idColumn = role === "FLM" ? "flmId" : "mrId";
    console.log("Uploading profile image for:", { playerId, role, imageName, table, idColumn });
    // Check if user exists
    const [[user]] = await db.query(
      `SELECT profileImage FROM ${table} WHERE ${idColumn} = ?`,
      [playerId]
    );
 
    if (!user) {
      // Delete uploaded file if user not found
      fs.unlinkSync(req.file.path);
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
 
    // Delete old profile image if exists
    if (user.profileImage) {
      const oldImagePath = path.join(__dirname, "../../profileImage", user.profileImage);
      if (fs.existsSync(oldImagePath)) {
        fs.unlinkSync(oldImagePath);
      }
    }
 
    // Update database
    await db.query(
      `UPDATE ${table} SET profileImage = ? WHERE ${idColumn} = ?`,
      [imageName, playerId]
    );
 
    res.status(200).json({
      success: true,
      message: "Profile image uploaded successfully",
      imageUrl: `http://192.168.1.5:4500/profileImage/${imageName}`,
      imageName,
    });
  } catch (err) {
    console.error("Error uploading profile image:", err);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
    });
  }
};
 
// ===== DELETE PROFILE IMAGE =====
export const deleteProfileImage = async (req, res) => {
  try {
    const { playerId, role } = req.body;
 
    if (!playerId || !role) {
      return res.status(400).json({
        success: false,
        message: "playerId and role are required",
      });
    }
 
    const table = role === "FLM" ? "flms" : "mrs";
    const idColumn = role === "FLM" ? "flmId" : "mrId";
 
    // Get current profile image
    const [[user]] = await db.query(
      `SELECT profileImage FROM ${table} WHERE ${idColumn} = ?`,
      [playerId]
    );
 
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
 
    if (!user.profileImage) {
      return res.status(400).json({
        success: false,
        message: "No profile image to delete",
      });
    }
 
    // Delete file from server
    const imagePath = path.join(__dirname, "../../profileImage", user.profileImage);
    if (fs.existsSync(imagePath)) {
      fs.unlinkSync(imagePath);
    }
 
    // Update database
    await db.query(
      `UPDATE ${table} SET profileImage = NULL WHERE ${idColumn} = ?`,
      [playerId]
    );
 
    res.status(200).json({
      success: true,
      message: "Profile image deleted successfully",
    });
  } catch (err) {
    console.error("Error deleting profile image:", err);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
    });
  }
};
 
// ===== GET PROFILE IMAGE =====
export const getProfileImage = async (req, res) => {
  try {
    const { playerId, role } = req.query;
 
    if (!playerId || !role) {
      return res.status(400).json({
        success: false,
        message: "playerId and role are required",
      });
    }
 
    const table = role === "FLM" ? "flms" : "mrs";
    const idColumn = role === "FLM" ? "flmId" : "mrId";
 
    const [[user]] = await db.query(
      `SELECT profileImage FROM ${table} WHERE ${idColumn} = ?`,
      [playerId]
    );
 
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
 
    res.status(200).json({
      success: true,
      imageUrl: user.profileImage
        ? `http://192.168.1.5:4500/profileImage/${user.profileImage}`
        : null,
      imageName: user.profileImage || null,
    });
  } catch (err) {
    console.error("Error getting profile image:", err);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
    });
  }
};
 
 