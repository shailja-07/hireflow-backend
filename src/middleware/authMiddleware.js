
const jwt = require("jsonwebtoken");

const authService = require("../services/authService");
const config = require("../config/config");
const asyncHandler = require("../utils/asyncHandler");

const protect = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[config.cookieName];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please log in.",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ["HS256"],
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired session. Please log in again.",
    });
  }

  if (!decoded.jti || !decoded.userId) {
    return res.status(401).json({
      success: false,
      message: "Invalid session.",
    });
  }

  const user = await authService.findActiveSessionUser(
    decoded.jti,
    decoded.userId
  );

  if (!user) {
    return res.status(401).json({
      success: false,
      message: "Session expired or revoked. Please log in again.",
    });
  }

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    is_active: user.is_active,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };

  next();
});

module.exports = {
  protect,
};
