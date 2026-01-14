import express from "express";
import multer from "multer";
import {
  uploadFile,
  uploadPrescription,
  getMyPrescriptions,
  getBrands,
  getCamps,
  getRejectedUploads,
  getApprovedUploads,
  getRejectedUploadsById,
  getApprovedUploadsById,
  resubmitUploads,
  downloadUploadImageForMr,
  viewUploadImageForMr, getMrDetails,
  getPendingUploads,
  getPendingUploadsById
} from "../controllers/mrControllers.js";
import { getAllActivityTypes } from "../controllers/adminControllers.js";

const router = express.Router();

// Configure multer for memory storage 
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept only JPG and JPEG formats
    const allowedMimeTypes = ["image/jpeg", "image/jpg"];
    const allowedExtensions = [".jpg", ".jpeg"];
    
    const fileExtension = file.originalname
      .toLowerCase()
      .substring(file.originalname.lastIndexOf("."));
    
    if (
      allowedMimeTypes.includes(file.mimetype.toLowerCase()) &&
      allowedExtensions.includes(fileExtension)
    ) {
      cb(null, true);
    } else {
      cb(new Error("Only JPG and JPEG image formats are allowed"), false);
    }
  },
});
router.post("/details", getMrDetails);
// Unified upload endpoint for all types (prescription, pob, camp)
router.post("/upload/:mrId", upload.array("uploadImage", 6), uploadFile); // Max 10 images
 
// router.put("/:mrId/uploads/:uploadId/resubmit",upload.array("uploadImage", 6),resubmitUploads);
 
// router.post("/uploadPrescription/:mrId", upload.single("prescriptionImage"), uploadPrescription);
router.get("/brands", getBrands);
router.get("/camps", getCamps);
router.get("/activity-types", getAllActivityTypes);
router.get("/:mrId/uploads/rejected/:uploadId", getRejectedUploadsById);
router.get("/:mrId/uploads/rejected", getRejectedUploads);
router.get("/:mrId/uploads/approved/:uploadId", getApprovedUploadsById);
router.get("/:mrId/uploads/approved", getApprovedUploads);
router.put("/:mrId/uploads/:uploadId/resubmit",upload.single("uploadImage"),resubmitUploads);
router.get("/:mrId/prescriptions", getMyPrescriptions);
router.get("/:mrId/uploads/:uploadId/download", downloadUploadImageForMr);
router.get("/:mrId/uploads/:uploadId/view", viewUploadImageForMr);
router.get("/:mrId/uploads/pending/:uploadId", getPendingUploadsById);
router.get("/:mrId/uploads/pending", getPendingUploads);


export default router;
