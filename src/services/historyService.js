
const db = require("../../database/db");

const getApplicationHistory = async (applicationId) => {
  const result = await db.query(
    `SELECT
       e.id,
       e.application_id,
       e.actor_id,
       e.event_type,
       e.old_stage,
       e.new_stage,
       e.metadata,
       e.created_at,

       u.name AS actor_name,
       u.email AS actor_email,
       u.role AS actor_role

     FROM application_events e

     LEFT JOIN users u
       ON u.id = e.actor_id

     WHERE e.application_id = $1

     ORDER BY e.created_at ASC, e.id ASC`,
    [applicationId]
  );

  return result.rows;
};

module.exports = {
  getApplicationHistory
};
