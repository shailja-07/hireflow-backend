
const express = require("express");

const {
  getStalledAlerts,
  getStalledAlertCount,
  dismissStalledAlert
} = require("../controllers/alertController");

const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(protect);
router.use(authorizeRoles("RECRUITER"));

router.get("/stalled", asyncHandler(getStalledAlerts));
router.get("/count", asyncHandler(getStalledAlertCount));

router.post(
  "/:applicationId/dismiss",
  asyncHandler(dismissStalledAlert)
);

module.exports = router;
