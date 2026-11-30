const express = require("express");

const {
  createJob,
  getJobs,
  getJobById,
  updateJob,
  archiveJob,
  restoreJob
} = require("../controllers/jobController");

const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(protect);

router.get("/", asyncHandler(getJobs));
router.get("/:id", asyncHandler(getJobById));

router.post(
  "/",
  authorizeRoles("RECRUITER"),
  asyncHandler(createJob)
);

router.patch(
  "/:id",
  authorizeRoles("RECRUITER"),
  asyncHandler(updateJob)
);

router.patch(
  "/:id/archive",
  authorizeRoles("RECRUITER"),
  asyncHandler(archiveJob)
);

router.patch(
  "/:id/restore",
  authorizeRoles("RECRUITER"),
  asyncHandler(restoreJob)
);

module.exports = router;