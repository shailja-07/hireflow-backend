
const express = require("express");

const controller = require("../controllers/historyController");

const { protect } = require("../middleware/authMiddleware");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(protect);

router.get(
  "/applications/:id/history",
  asyncHandler(controller.getHistory)
);

module.exports = router;
