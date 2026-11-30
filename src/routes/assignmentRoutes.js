
const express = require("express");

const controller = require("../controllers/assignmentController");
const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(protect);

router.get(
  "/applications/:id/assignments",
  asyncHandler(controller.list)
);

router.post(
  "/applications/:id/assignments",
  authorizeRoles("RECRUITER"),
  asyncHandler(controller.assign)
);

router.delete(
  "/applications/:id/assignments/:interviewerId",
  authorizeRoles("RECRUITER"),
  asyncHandler(controller.unassign)
);

module.exports = router;
