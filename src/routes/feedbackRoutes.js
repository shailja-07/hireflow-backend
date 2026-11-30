
const express = require("express");

const controller = require("../controllers/feedbackController");
const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(protect);

router.get(
  "/applications/:id/feedback",
  authorizeRoles("RECRUITER"),
  asyncHandler(controller.list)
);

router.post(
  "/applications/:id/feedback",
  authorizeRoles("INTERVIEWER"),
  asyncHandler(controller.submit)
);

module.exports = router;
