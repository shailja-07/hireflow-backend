
const db = require("../../database/db");

const getDashboardMetrics = async () => {
  const result = await db.query(`
    SELECT
      (
        SELECT COUNT(*)::INT
        FROM job_openings
        WHERE status = 'OPEN'
          AND archived_at IS NULL
      ) AS open_positions,

      (
        SELECT COUNT(*)::INT
        FROM applications
        WHERE deleted_at IS NULL
          AND stage NOT IN ('HIRED', 'REJECTED')
      ) AS active_applications,

      (
        SELECT COUNT(*)::INT
        FROM interviews i
        JOIN applications a
          ON a.id = i.application_id
        WHERE a.deleted_at IS NULL
          AND i.status = 'SCHEDULED'
          AND i.scheduled_at >= date_trunc('week', NOW())
          AND i.scheduled_at < date_trunc('week', NOW())
              + INTERVAL '1 week'
      ) AS interviews_this_week,

      (
        SELECT COUNT(*)::INT
        FROM applications
        WHERE deleted_at IS NULL
          AND stage = 'HIRED'
          AND hired_at >= date_trunc('month', NOW())
          AND hired_at < date_trunc('month', NOW())
              + INTERVAL '1 month'
      ) AS hires_this_month
  `);

  return result.rows[0];
};

const getApplicationsByJob = async () => {
  const result = await db.query(`
    SELECT
      j.id AS job_id,
      j.title AS job_title,
      COUNT(a.id)::INT AS application_count

    FROM job_openings j

    LEFT JOIN applications a
      ON a.job_id = j.id
      AND a.deleted_at IS NULL

    WHERE j.archived_at IS NULL

    GROUP BY j.id, j.title

    ORDER BY application_count DESC, j.title ASC
  `);

  return result.rows;
};

const getApplicationsByStage = async () => {
  const result = await db.query(`
    SELECT
      stage,
      COUNT(*)::INT AS application_count

    FROM applications

    WHERE deleted_at IS NULL

    GROUP BY stage

    ORDER BY
      CASE stage
        WHEN 'APPLIED' THEN 1
        WHEN 'SCREENING' THEN 2
        WHEN 'INTERVIEW' THEN 3
        WHEN 'OFFER' THEN 4
        WHEN 'HIRED' THEN 5
        WHEN 'REJECTED' THEN 6
      END
  `);

  return result.rows;
};

const getWeeklyApplications = async () => {
  const result = await db.query(`
    WITH weeks AS (
      SELECT generate_series(
        date_trunc('week', CURRENT_DATE) - INTERVAL '11 weeks',
        date_trunc('week', CURRENT_DATE),
        INTERVAL '1 week'
      ) AS week_start
    )

    SELECT
      TO_CHAR(w.week_start, 'YYYY-MM-DD') AS week,
      COUNT(a.id)::INT AS application_count

    FROM weeks w

    LEFT JOIN applications a
      ON a.applied_at >= w.week_start
      AND a.applied_at < w.week_start + INTERVAL '1 week'
      AND a.deleted_at IS NULL

    GROUP BY w.week_start

    ORDER BY w.week_start ASC
  `);

  return result.rows;
};

const getDashboard = async () => {
  const [
    metrics,
    applicationsByJob,
    applicationsByStage,
    weeklyApplications
  ] = await Promise.all([
    getDashboardMetrics(),
    getApplicationsByJob(),
    getApplicationsByStage(),
    getWeeklyApplications()
  ]);

  return {
    metrics,
    charts: {
      applicationsByJob,
      applicationsByStage,
      weeklyApplications
    }
  };
};

module.exports = {
  getDashboard
};
