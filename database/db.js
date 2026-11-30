
const { Pool } = require("pg");

require("dotenv").config();

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is required before initializing PostgreSQL."
  );
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

  ssl:
    process.env.NODE_ENV === "production"
      ? { rejectUnauthorized: false }
      : false,

  max: 10,

  idleTimeoutMillis: 30000,

  connectionTimeoutMillis: 10000,
});

pool.on("connect", () => {
  console.log("PostgreSQL client connected");
});

pool.on("error", (error) => {
  console.error(
    "Unexpected PostgreSQL pool error:",
    error.message
  );
});

const query = (text, params) => {
  return pool.query(text, params);
};

const getClient = () => {
  return pool.connect();
};

const testConnection = async () => {
  try {
    const result = await pool.query(
      "SELECT NOW() AS current_time"
    );

    return result.rows[0].current_time;
  } catch (error) {
    console.error(
      "Database connection failed:",
      error.message
    );

    throw error;
  }
};

module.exports = {
  pool,
  query,
  getClient,
  testConnection,
};
