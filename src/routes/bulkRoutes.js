
const express = require("express");

const controller = require("../controllers/bulkController");

const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.post(
  "/bulk-stage",
  protect,
  authorizeRoles("RECRUITER"),
  asyncHandler(controller.bulkAdvance)
);

router.post(
  "/bulk-reject",
  protect,
  authorizeRoles("RECRUITER"),
  asyncHandler(controller.bulkReject)
);

router.get(
  "/export.csv",
  protect,
  authorizeRoles("RECRUITER"),
  asyncHandler(controller.exportApplications)
);

module.exports = router;
