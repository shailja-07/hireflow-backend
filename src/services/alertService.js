
const db = require("../../database/db");

const getStalledAlerts = async (stage = null) => {
  const result = await db.query(
    `SELECT
        a.id AS application_id,
        c.name AS candidate_name,
        c.email AS candidate_email,
        j.id AS job_id,
        j.title AS job_title,
        a.stage,
        a.stage_changed_at,
        FLOOR(
          EXTRACT(EPOCH FROM (NOW() - a.stage_changed_at)) / 86400
        )::INTEGER AS stalled_days
     FROM applications a
     JOIN candidates c ON c.id = a.candidate_id
     JOIN job_openings j ON j.id = a.job_id
     WHERE a.deleted_at IS NULL
       AND a.stage NOT IN ('HIRED', 'REJECTED')
       AND a.stage_changed_at < NOW() - INTERVAL '10 days'
       AND ($1::application_stage IS NULL OR a.stage = $1::application_stage)
       AND NOT EXISTS (
         SELECT 1
         FROM alert_dismissals ad
         WHERE ad.application_id = a.id
           AND ad.stage_entered_at = a.stage_changed_at
       )
     ORDER BY a.stage_changed_at ASC`,
    [stage]
  );

  return result.rows;
};

const getStalledAlertCount = async () => {
  const result = await db.query(
    `SELECT COUNT(*)::INTEGER AS count
     FROM applications a
     WHERE a.deleted_at IS NULL
       AND a.stage NOT IN ('HIRED', 'REJECTED')
       AND a.stage_changed_at < NOW() - INTERVAL '10 days'
       AND NOT EXISTS (
         SELECT 1
         FROM alert_dismissals ad
         WHERE ad.application_id = a.id
           AND ad.stage_entered_at = a.stage_changed_at
       )`
  );

  return result.rows[0].count;
};

const dismissStalledAlert = async (applicationId, recruiterId) => {
  const result = await db.query(
    `INSERT INTO alert_dismissals (
       application_id,
       stage_entered_at,
       dismissed_by
     )
     SELECT
       a.id,
       a.stage_changed_at,
       $2
     FROM applications a
     WHERE a.id = $1
       AND a.deleted_at IS NULL
       AND a.stage NOT IN ('HIRED', 'REJECTED')
       AND a.stage_changed_at < NOW() - INTERVAL '10 days'
     ON CONFLICT (application_id, stage_entered_at)
     DO NOTHING
     RETURNING id, application_id, stage_entered_at, dismissed_at`,
    [applicationId, recruiterId]
  );

  if (result.rowCount > 0) {
    return {
      status: "dismissed",
      dismissal: result.rows[0]
    };
  }

  const applicationResult = await db.query(
    `SELECT id, stage, stage_changed_at, deleted_at
     FROM applications
     WHERE id = $1`,
    [applicationId]
  );

  const application = applicationResult.rows[0];

  if (!application || application.deleted_at) {
    return { status: "not_found" };
  }

  const isStalled =
    !["HIRED", "REJECTED"].includes(application.stage) &&
    new Date(application.stage_changed_at).getTime() <
      Date.now() - 10 * 24 * 60 * 60 * 1000;

  if (!isStalled) {
    return { status: "not_stalled" };
  }

  return { status: "already_dismissed" };
};

module.exports = {
  getStalledAlerts,
  getStalledAlertCount,
  dismissStalledAlert
};
