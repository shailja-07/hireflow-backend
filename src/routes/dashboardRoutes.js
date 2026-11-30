
const express = require("express");

const controller = require("../controllers/dashboardController");

const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(protect, authorizeRoles("RECRUITER"));

router.get(
  "/",
  asyncHandler(controller.getDashboard)
);

module.exports = router;
