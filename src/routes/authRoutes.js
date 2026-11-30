const express = require("express");

const {
  login,
  logout,
  getCurrentUser
} = require("../controllers/authController");

const { protect } = require("../middleware/authMiddleware");
const loginRateLimiter = require("../middleware/loginRateLimiter");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.post("/login", loginRateLimiter, asyncHandler(login));


router.post("/logout", logout);

router.get("/me", protect, getCurrentUser);

module.exports = router;