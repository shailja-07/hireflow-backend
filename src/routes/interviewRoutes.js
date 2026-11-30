
const express = require("express");

const controller = require("../controllers/interviewController");

const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(protect);

router.get(
  "/",
  asyncHandler(controller.list)
);

router.post(
  "/applications/:id",
  authorizeRoles("RECRUITER"),
  asyncHandler(controller.create)
);

router.patch(
  "/:id",
  asyncHandler(controller.update)
);

module.exports = router;
