import express from "express";
import {
  getMyBoard,
  // movePawnFromFE,
  getMrsByFlm,
  updateMrAccess,
  getFlmStats,
  getPendingPrescriptionsForFlm,
  getPendingUploadsForFlm,
  reviewUpload,
  downloadUploadImage,
  viewUploadImage,
  getRecentMatches,
  getUserStats,
  getPrescriptionForFlm,
  getUploadForFlm,
  getMovesLeaderboard,
  getLeaderboardDateFilters,
  getMovesEarnedLeaderboard,
  getMovesLostLeaderboard,
  getPointsLeaderboard,
  getKillsLeaderboard,
  getMrPointsLeaderboard,
  getDiceRollBalanceLeaderboard,
  getHomeLeaderboard,
  getPrescriptionPointsLeaderboard, getFlmDetails, getOtherBoards, getBoardsByStatus, getLastFiveMatches, getActiveBoardsForFlm,
  getLast5GamesStats,
  giveAccessToMrs,
  revokeAccessFromMrs,
  getTeamPointsLeaderboard,
  
} from "../controllers/flmControllers.js";

const router = express.Router();
router.post("/details", getFlmDetails);
router.post("/boards/navigate", getOtherBoards);
router.post("/boards/status", getBoardsByStatus);
router.get("/:flmId/boards/active", getActiveBoardsForFlm);
router.post("/lastFiveMatches", getLastFiveMatches);

router.get("/board/:userId", getMyBoard);
// router.post("/move", movePawn);
// router.post("/move", movePawnFromFE);

router.get("/recent-matches", getRecentMatches);
router.get("/user/stats", getUserStats);


router.get("/leaderboard/filters", getLeaderboardDateFilters);
router.get("/leaderboard/team/points", getTeamPointsLeaderboard);
router.get("/leaderboard/moves", getMovesLeaderboard);
router.get("/leaderboard/moves-earned", getMovesEarnedLeaderboard);
router.get("/leaderboard/moves-lost", getMovesLostLeaderboard);
router.get("/leaderboard/kills", getKillsLeaderboard);
router.get("/leaderboard/mr-points", getMrPointsLeaderboard);
router.get("/leaderboard/dice-roll-balance", getDiceRollBalanceLeaderboard);
router.get("/leaderboard/home", getHomeLeaderboard);
// router.get("/leaderboard/points", getPointsLeaderboard);
// router.get("/leaderboard/prescription-points", getPrescriptionPointsLeaderboard);

// router.get("/:managerId/prescriptions/pending", getPendingPrescriptionsForFlm);
router.get("/:managerId/uploads/pending", getPendingUploadsForFlm);
// router.post("/:managerId/prescriptions/:prescriptionId/review", reviewPrescription);
router.post("/:managerId/uploads/:uploadId/review", reviewUpload);
// router.get("/:managerId/prescriptions/:prescriptionId/download", downloadUploadImage);
router.get("/:managerId/uploads/:uploadId/download", downloadUploadImage);
router.get("/:managerId/uploads/:uploadId/view", viewUploadImage);
// router.get("/:managerId/prescriptions/:prescriptionId", getPrescriptionForFlm);
router.get("/:managerId/uploads/:uploadId", getUploadForFlm);

router.get("/:managerId/mrs", getMrsByFlm);
router.patch("/:managerId/mrs/:mrId/access", updateMrAccess);
router.post("/:flmId/mrs/give-access", giveAccessToMrs);
router.post("/:flmId/mrs/revoke-access", revokeAccessFromMrs);

router.get("/stats/:flmId", getFlmStats);

router.get(
  "/getLast5GamesStats/:playerId/:role",
  getLast5GamesStats
);


export default router;
