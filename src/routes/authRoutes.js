
const express = require("express");

const authController = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");
const loginRateLimiter = require("../middleware/loginRateLimiter");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

if (
  typeof authController.login !== "function" ||
  typeof authController.logout !== "function" ||
  typeof authController.getCurrentUser !== "function" ||
  typeof protect !== "function" ||
  typeof loginRateLimiter !== "function"
) {
  throw new Error(
    "Auth route configuration error: one or more middleware/controller exports are missing."
  );
}

router.post(
  "/login",
  loginRateLimiter,
  asyncHandler(authController.login)
);

router.post(
  "/logout",
  asyncHandler(authController.logout)
);

router.get(
  "/me",
  protect,
  asyncHandler(authController.getCurrentUser)
);

module.exports = router;
