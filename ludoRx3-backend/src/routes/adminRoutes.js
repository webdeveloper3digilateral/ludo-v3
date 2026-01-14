import express from "express";
import {
  startGameWithExpiration,
  createBrand,
  updateBrand,
  getBrandById,
  getAllBrands,
  createCamp,
  updateCamp,
  getCampById,
  getAllCamps,
  createUploadType,
  updateUploadType,
  getUploadTypeById,
  getAllUploadTypes,
  deleteUploadType,
  createActivityType,
  updateActivityType,
  getActivityTypeById,
  getAllActivityTypes,
  deleteActivityType,
  config,
  updateConfig,
  resetBoards,
  givePoints,
  startManualGame,
  giveDiceRollsToPlayers,
  giveDiceRollsToRole,
  getAllUploads,
  getAllPlayers,
  getAllGames,
  downloadUploadImageAdmin, startGameRandom, insertBoardsFromExcel, resetBoard,
  getDashboardStats,
    getTeamDetailsByTeamName,
  getPointsTableByTeamName,
  getTeamStatsByTeamName,
  getAllTeamNames
  // applyMedianMoveAdjustment,
} from "../controllers/adminControllers.js";

const router = express.Router();

router.post("/startGameRandom", startGameRandom);
router.post("/startGameExcel", insertBoardsFromExcel);
router.post("/resetBoard", resetBoard);

//dashboard stats
router.get("/dashboard", getDashboardStats);
 

router.post("/startGameWithExpiration", startGameWithExpiration);
router.post("/resetBoards", resetBoards);
router.post("/givePoints", givePoints);

// Brand management routes
router.post("/brands", createBrand);
router.get("/brands", getAllBrands);
router.get("/brands/:id", getBrandById);
router.put("/brands/:id", updateBrand);

// Camp management routes
router.post("/camps", createCamp);
router.get("/camps", getAllCamps);
router.get("/camps/:id", getCampById);
router.put("/camps/:id", updateCamp);

// Upload Types management routes (old APIs - kept for backward compatibility)
router.post("/upload-types", createUploadType);
router.get("/upload-types", getAllUploadTypes);
router.get("/upload-types/:id", getUploadTypeById);
router.put("/upload-types/:id", updateUploadType);
router.delete("/upload-types/:id", deleteUploadType);

// Activity Types management routes (new APIs with activitySpecificFields support)
router.post("/activity-types", createActivityType);
router.get("/activity-types", getAllActivityTypes);
router.get("/activity-types/:id", getActivityTypeById);
router.put("/activity-types/:id", updateActivityType);
router.delete("/activity-types/:id", deleteActivityType);

// Uploads management routes
router.get("/uploads", getAllUploads);

router.post("/startManualGame",startManualGame)

//point-move config
// router.post("/moves/median-adjustment", configs);
router.post("/moves/config", config);
router.put("/moves/config/:id", updateConfig);

router.post("/giveDiceRollsToPlayers",giveDiceRollsToPlayers)
router.post("/giveDiceRollsToRole", giveDiceRollsToRole)


router.get("/allPlayers", getAllPlayers);
router.get("/allGames", getAllGames);
router.get("/uploads/:uploadId/download", downloadUploadImageAdmin);


router.get(
  "/team/:teamName/details",
  getTeamDetailsByTeamName
);

router.get(
  "/team/:teamName/points-table",
  getPointsTableByTeamName
);

router.get(
  "/team/:teamName/stats",
  getTeamStatsByTeamName
);

router.get("/getTeamNames", getAllTeamNames);
 

export default router;
