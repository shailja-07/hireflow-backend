
require("dotenv").config();

const requiredEnv = [
  "DATABASE_URL",
  "JWT_SECRET",
  "CLIENT_URL",
];

for (const key of requiredEnv) {
  if (!process.env[key]) {
    throw new Error(
      `Missing required environment variable: ${key}`
    );
  }
}

if (process.env.JWT_SECRET.length < 32) {
  throw new Error(
    "JWT_SECRET must be at least 32 characters long."
  );
}

let clientUrl;

try {
  clientUrl = new URL(process.env.CLIENT_URL).origin;
} catch {
  throw new Error(
    "CLIENT_URL must be a valid absolute URL, such as https://your-app.vercel.app."
  );
}

const parsedPort = Number.parseInt(
  process.env.PORT || "5000",
  10
);

if (
  !Number.isInteger(parsedPort) ||
  parsedPort < 1 ||
  parsedPort > 65535
) {
  throw new Error(
    "PORT must be a valid TCP port between 1 and 65535."
  );
}

module.exports = {
  port: parsedPort,

  nodeEnv: process.env.NODE_ENV || "development",

  databaseUrl: process.env.DATABASE_URL,

  jwtSecret: process.env.JWT_SECRET,

  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d",

  clientUrl,

  cookieName: "hireflow_token",

  jwtIssuer: process.env.JWT_ISSUER || "hireflow-api",

  jwtAudience: process.env.JWT_AUDIENCE || "hireflow-client",

  cookieMaxAge: 24 * 60 * 60 * 1000,
};
