
const db = require("../../database/db");

const findUserByEmail = async (email) => {
  const result = await db.query(
    `SELECT
       id,
       name,
       email,
       password_hash,
       role,
       is_active,
       created_at,
       updated_at
     FROM users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [email]
  );

  return result.rows[0] || null;
};

const createSession = async (jti, userId, expiresAt) => {
  await db.query(
    `INSERT INTO auth_sessions (jti, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [jti, userId, expiresAt]
  );
};

const findActiveSessionUser = async (jti, userId) => {
  const result = await db.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.role,
       u.is_active,
       u.created_at,
       u.updated_at
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.jti = $1
       AND s.user_id = $2
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND u.is_active = TRUE
     LIMIT 1`,
    [jti, userId]
  );

  return result.rows[0] || null;
};

const revokeSession = async (jti) => {
  await db.query(
    `UPDATE auth_sessions
     SET revoked_at = NOW()
     WHERE jti = $1
       AND revoked_at IS NULL`,
    [jti]
  );
};

module.exports = {
  findUserByEmail,
  createSession,
  findActiveSessionUser,
  revokeSession,
};
