const express = require("express");

const {
  createApplication,
  getApplications,
  getApplicationById,
  updateApplication,
  deleteApplication
} = require("../controllers/applicationController");

const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(protect);

router.get("/", asyncHandler(getApplications));
router.get("/:id", asyncHandler(getApplicationById));

router.post(
  "/",
  authorizeRoles("RECRUITER"),
  asyncHandler(createApplication)
);

router.patch(
  "/:id",
  authorizeRoles("RECRUITER"),
  asyncHandler(updateApplication)
);

router.delete(
  "/:id",
  authorizeRoles("RECRUITER"),
  asyncHandler(deleteApplication)
);

module.exports = router;