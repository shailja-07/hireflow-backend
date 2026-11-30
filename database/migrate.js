
require("dotenv").config();

const fs = require("fs");
const path = require("path");

const { getClient } = require("./db");

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

const runMigrations = async () => {
  let client;

  try {
    client = await getClient();

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    if (files.length === 0) {
      console.log("No migration files found.");
      return;
    }

    console.log(`Found ${files.length} migration files.`);

    for (const file of files) {
      const filePath = path.join(MIGRATIONS_DIR, file);

      const sql = fs.readFileSync(filePath, "utf8");

      // Ignore empty or whitespace-only migration files.
      if (!sql.trim()) {
        console.log(`Skipping empty migration: ${file}`);
        continue;
      }

      const existing = await client.query(
        `SELECT id
         FROM schema_migrations
         WHERE filename = $1`,
        [file]
      );

      if (existing.rowCount > 0) {
        console.log(`Already applied: ${file}`);
        continue;
      }

      console.log(`Running migration: ${file}`);

      await client.query("BEGIN");

      try {
        await client.query(sql);

        await client.query(
          `INSERT INTO schema_migrations (filename)
           VALUES ($1)`,
          [file]
        );

        await client.query("COMMIT");

        console.log(`Migration completed: ${file}`);
      } catch (error) {
        await client.query("ROLLBACK");

        console.error(`Migration failed: ${file}`);
        throw error;
      }
    }

    console.log("All migrations completed successfully.");
  } catch (error) {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (client) {
      client.release();
    }
  }
};

runMigrations().catch((error) => {
  console.error("Unexpected migration error:", error);
  process.exitCode = 1;
});
