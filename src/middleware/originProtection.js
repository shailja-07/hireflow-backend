const config = require("../config/config");

const allowedOrigin = new URL(config.clientUrl).origin;

const originProtection = (req, res, next) => {
  const modifyingMethods = ["POST", "PUT", "PATCH", "DELETE"];

  if (!modifyingMethods.includes(req.method)) {
    return next();
  }

  const origin = req.get("origin");
  const referer = req.get("referer");

  let requestOrigin = origin;

  // Use Referer as a fallback when Origin is absent.
  if (!requestOrigin && referer) {
    try {
      requestOrigin = new URL(referer).origin;
    } catch {
      requestOrigin = null;
    }
  }

  if (!requestOrigin || requestOrigin !== allowedOrigin) {
    return res.status(403).json({
      success: false,
      message: "Request origin is not allowed."
    });
  }

  next();
};

module.exports = originProtection;