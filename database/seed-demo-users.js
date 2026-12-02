
require("dotenv").config();

const bcrypt = require("bcryptjs");
const { getClient } = require("./db");

const DEMO_PASSWORD = "Demo@12345";

const demoUsers = [
  {
    name: "Demo Recruiter",
    email: "recruiter@hireflow.demo",
    role: "RECRUITER",
  },
  {
    name: "Aarav Sharma",
    email: "interviewer1@hireflow.demo",
    role: "INTERVIEWER",
  },
  {
    name: "Priya Verma",
    email: "interviewer2@hireflow.demo",
    role: "INTERVIEWER",
  },
  {
    name: "Rohan Gupta",
    email: "interviewer3@hireflow.demo",
    role: "INTERVIEWER",
  },
];

async function seedDemoUsers() {
  if (process.env.NODE_ENV !== "production") {
    throw new Error("This script is intended for the production database.");
  }

  if (process.env.ALLOW_PRODUCTION_DEMO_USERS !== "true") {
    throw new Error(
      "Set ALLOW_PRODUCTION_DEMO_USERS=true to explicitly allow demo-user creation."
    );
  }

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing.");
  }

  let client;
  let transactionStarted = false;

  try {
    client = await getClient();

    await client.query("BEGIN");
    transactionStarted = true;

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

    for (const user of demoUsers) {
      const existing = await client.query(
        `SELECT id, role, is_active
         FROM users
         WHERE LOWER(email) = LOWER($1)`,
        [user.email]
      );

      if (existing.rowCount > 0) {
        const account = existing.rows[0];

        if (account.role !== user.role) {
          throw new Error(
            `Role mismatch for ${user.email}. Expected ${user.role}.`
          );
        }

        if (!account.is_active) {
          throw new Error(
            `Account ${user.email} exists but is inactive.`
          );
        }

        console.log(`Already exists; left unchanged: ${user.email}`);
        continue;
      }

      await client.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)`,
        [user.name, user.email, passwordHash, user.role]
      );

      console.log(`Created: ${user.email}`);
    }

    await client.query("COMMIT");
    transactionStarted = false;

    console.log("\nDemo accounts processed successfully.");
    console.log("Password for newly created accounts:", DEMO_PASSWORD);
  } catch (error) {
    if (client && transactionStarted) {
      await client.query("ROLLBACK");
    }

    console.error("Demo-user creation failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (client) {
      client.release();
    }
  }
}

seedDemoUsers();
