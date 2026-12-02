
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const authService = require("../services/authService");
const config = require("../config/config");
const { loginSchema } = require("../validators/authValidator");

const cookieOptions = {
  httpOnly: true,
  secure: config.nodeEnv === "production",
  sameSite: config.nodeEnv === "production" ? "none" : "lax",
  maxAge: config.cookieMaxAge,
  path: "/",
};

const createToken = (user, jti) => {
  return jwt.sign(
    { userId: user.id },
    config.jwtSecret,
    {
      algorithm: "HS256",
      expiresIn: config.jwtExpiresIn,
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
      jwtid: jti,
    }
  );
};

const login = async (req, res) => {
  const validation = loginSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: validation.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const { email, password } = validation.data;

  const user = await authService.findUserByEmail(email);

  if (!user || !user.is_active) {
    return res.status(401).json({
      success: false,
      message: "Invalid email or password",
    });
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!passwordMatches) {
    return res.status(401).json({
      success: false,
      message: "Invalid email or password",
    });
  }

  const jti = crypto.randomUUID();
  const token = createToken(user, jti);
  const decoded = jwt.decode(token);

  await authService.createSession(
    jti,
    user.id,
    new Date(decoded.exp * 1000)
  );

  res.cookie(config.cookieName, token, cookieOptions);

  return res.status(200).json({
    success: true,
    message: "Login successful",
    data: {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        is_active: user.is_active,
        created_at: user.created_at,
        updated_at: user.updated_at,
      },
    },
  });
};

const logout = async (req, res) => {
  const token = req.cookies?.[config.cookieName];

  if (token) {
    try {
      const decoded = jwt.verify(token, config.jwtSecret, {
        algorithms: ["HS256"],
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
        ignoreExpiration: true,
      });

      if (decoded.jti) {
        await authService.revokeSession(decoded.jti);
      }
    } catch (error) {
      // Clear the cookie even if the token is invalid.
    }
  }

  res.clearCookie(config.cookieName, {
    httpOnly: true,
    secure: config.nodeEnv === "production",
    sameSite: config.nodeEnv === "production" ? "none" : "lax",
    path: "/",
  });

  return res.status(200).json({
    success: true,
    message: "Logout successful",
  });
};

const getCurrentUser = (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
};

module.exports = {
  login,
  logout,
  getCurrentUser,
};
