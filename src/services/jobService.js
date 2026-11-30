const db = require("../../database/db");

const createJob = async ({ title, department, description, createdBy }) => {
  const result = await db.query(
    `INSERT INTO job_openings
      (title, department, description, created_by)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [title, department, description, createdBy]
  );

  return result.rows[0];
};

const getJobs = async ({ includeArchived = false }) => {
  const result = await db.query(
    `SELECT
        j.id,
        j.title,
        j.department,
        j.description,
        j.status,
        j.archived_at,
        j.created_at,
        j.updated_at,
        u.name AS created_by_name,
        COUNT(a.id) FILTER (WHERE a.deleted_at IS NULL)::INT AS application_count
     FROM job_openings j
     LEFT JOIN users u ON u.id = j.created_by
     LEFT JOIN applications a ON a.job_id = j.id
     WHERE ($1::BOOLEAN = TRUE OR j.archived_at IS NULL)
     GROUP BY j.id, u.name
     ORDER BY j.created_at DESC`,
    [includeArchived]
  );

  return result.rows;
};

const findJobById = async (id) => {
  const result = await db.query(
    `SELECT *
     FROM job_openings
     WHERE id = $1`,
    [id]
  );

  return result.rows[0] || null;
};

const updateJob = async (id, fields) => {
  const allowedFields = ["title", "department", "description", "status"];

  const updates = Object.entries(fields).filter(([key]) =>
    allowedFields.includes(key)
  );

  const values = updates.map(([, value]) => value);
  const assignments = updates.map(
    ([key], index) => `${key} = $${index + 1}`
  );

  values.push(id);

  const result = await db.query(
    `UPDATE job_openings
     SET ${assignments.join(", ")}
     WHERE id = $${values.length}
       AND archived_at IS NULL
     RETURNING *`,
    values
  );

  return result.rows[0] || null;
};

const archiveJob = async (id) => {
  const result = await db.query(
    `UPDATE job_openings
     SET archived_at = NOW()
     WHERE id = $1
       AND archived_at IS NULL
     RETURNING *`,
    [id]
  );

  return result.rows[0] || null;
};

const restoreJob = async (id) => {
  const result = await db.query(
    `UPDATE job_openings
     SET archived_at = NULL
     WHERE id = $1
       AND archived_at IS NOT NULL
     RETURNING *`,
    [id]
  );

  return result.rows[0] || null;
};

module.exports = {
  createJob,
  getJobs,
  findJobById,
  updateJob,
  archiveJob,
  restoreJob
};