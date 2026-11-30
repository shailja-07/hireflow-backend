
const express = require("express");

const controller = require("../controllers/pipelineController");
const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(protect, authorizeRoles("RECRUITER"));

router.post(
  "/applications/:id/advance",
  asyncHandler(controller.advance)
);

router.post(
  "/applications/:id/reject",
  asyncHandler(controller.reject)
);

router.post(
  "/applications/:id/reinstate",
  asyncHandler(controller.reinstate)
);

module.exports = router;
