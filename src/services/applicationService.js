const db = require("../../database/db");

const applicationSelect = `
  SELECT
    a.id,
    a.job_id,
    a.candidate_id,
    a.source,
    a.notes,
    a.stage,
    a.rejected_from_stage,
    a.applied_at,
    a.stage_changed_at,
    a.hired_at,
    a.updated_at,
    c.name AS candidate_name,
    c.email AS candidate_email,
    j.title AS job_title,
    j.department AS job_department
  FROM applications a
  JOIN candidates c ON c.id = a.candidate_id
  JOIN job_openings j ON j.id = a.job_id
`;

const createApplication = async ({
  jobId,
  candidateName,
  candidateEmail,
  source,
  notes,
  actorId
}) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const jobResult = await client.query(
      `SELECT id
       FROM job_openings
       WHERE id = $1
         AND status = 'OPEN'
         AND archived_at IS NULL
       FOR UPDATE`,
      [jobId]
    );

    if (jobResult.rowCount === 0) {
      const error = new Error("This job opening is not available.");
      error.statusCode = 400;
      throw error;
    }

    const candidateResult = await client.query(
      `INSERT INTO candidates (name, email)
       VALUES ($1, $2)
       ON CONFLICT ((LOWER(email)))
       DO UPDATE SET
         name = EXCLUDED.name,
         updated_at = NOW()
       RETURNING id`,
      [candidateName, candidateEmail]
    );

    const candidateId = candidateResult.rows[0].id;

    const applicationResult = await client.query(
      `INSERT INTO applications
        (candidate_id, job_id, source, notes)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [candidateId, jobId, source, notes]
    );

    const applicationId = applicationResult.rows[0].id;

    await client.query(
      `INSERT INTO application_events
        (application_id, actor_id, event_type, new_stage, metadata)
       VALUES ($1, $2, 'APPLICATION_CREATED', 'APPLIED', $3)`,
      [
        applicationId,
        actorId,
        JSON.stringify({ source })
      ]
    );

    await client.query("COMMIT");

    return applicationId;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const getApplications = async ({
  user,
  search,
  jobId,
  stage,
  source,
  sortBy,
  order,
  page,
  limit
}) => {
  const conditions = ["a.deleted_at IS NULL"];
  const values = [];

  const addCondition = (condition, value) => {
    values.push(value);
    conditions.push(condition.replace("?", `$${values.length}`));
  };

  if (user.role === "INTERVIEWER") {
    values.push(user.id);
    conditions.push(
      `EXISTS (
        SELECT 1
        FROM application_assignments aa
        WHERE aa.application_id = a.id
          AND aa.interviewer_id = $${values.length}
      )`
    );
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(
      `(c.name ILIKE $${values.length} OR c.email ILIKE $${values.length})`
    );
  }

  if (jobId) addCondition("a.job_id = ?", Number(jobId));
  if (stage) addCondition("a.stage = ?", stage);
  if (source) addCondition("a.source ILIKE ?", `%${source}%`);

  const whereClause = conditions.join(" AND ");

  const sortColumns = {
    appliedAt: "a.applied_at",
    stage: "a.stage",
    updatedAt: "a.updated_at"
  };

  const sortColumn = sortColumns[sortBy] || "a.applied_at";
  const sortOrder = order === "asc" ? "ASC" : "DESC";

  const countResult = await db.query(
    `SELECT COUNT(*)::INT AS total
     FROM applications a
     JOIN candidates c ON c.id = a.candidate_id
     WHERE ${whereClause}`,
    values
  );

  const offset = (page - 1) * limit;

  const listValues = [...values, limit, offset];

  const result = await db.query(
    `${applicationSelect}
     WHERE ${whereClause}
     ORDER BY ${sortColumn} ${sortOrder}, a.id DESC
     LIMIT $${listValues.length - 1}
     OFFSET $${listValues.length}`,
    listValues
  );

  return {
    applications: result.rows,
    total: countResult.rows[0].total,
    page,
    limit,
    totalPages: Math.ceil(countResult.rows[0].total / limit)
  };
};

const getApplicationById = async (id, user) => {
  const values = [id];

  let accessCondition = "";

  if (user.role === "INTERVIEWER") {
    values.push(user.id);
    accessCondition = `
      AND EXISTS (
        SELECT 1
        FROM application_assignments aa
        WHERE aa.application_id = a.id
          AND aa.interviewer_id = $2
      )
    `;
  }

  const result = await db.query(
    `${applicationSelect}
     WHERE a.id = $1
       AND a.deleted_at IS NULL
       ${accessCondition}`,
    values
  );

  return result.rows[0] || null;
};

const updateApplication = async ({
  id,
  fields,
  actorId
}) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const currentResult = await client.query(
      `SELECT a.id, a.candidate_id, a.source, a.notes
       FROM applications a
       WHERE a.id = $1 AND a.deleted_at IS NULL
       FOR UPDATE`,
      [id]
    );

    if (currentResult.rowCount === 0) {
      const error = new Error("Application not found.");
      error.statusCode = 404;
      throw error;
    }

    const current = currentResult.rows[0];

    if (fields.candidateName || fields.candidateEmail) {
      const candidateResult = await client.query(
        `SELECT name, email
         FROM candidates
         WHERE id = $1`,
        [current.candidate_id]
      );

      const candidate = candidateResult.rows[0];

      await client.query(
        `UPDATE candidates
         SET name = $1, email = $2, updated_at = NOW()
         WHERE id = $3`,
        [
          fields.candidateName ?? candidate.name,
          fields.candidateEmail ?? candidate.email,
          current.candidate_id
        ]
      );
    }

    const source = fields.source ?? current.source;
    const notes = fields.notes ?? current.notes;

    await client.query(
      `UPDATE applications
       SET source = $1, notes = $2, updated_at = NOW()
       WHERE id = $3`,
      [source, notes, id]
    );

    await client.query(
      `INSERT INTO application_events
        (application_id, actor_id, event_type, metadata)
       VALUES ($1, $2, 'APPLICATION_UPDATED', $3)`,
      [
        id,
        actorId,
        JSON.stringify({ updatedFields: Object.keys(fields) })
      ]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const softDeleteApplication = async (id, actorId) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `UPDATE applications
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id`,
      [id]
    );

    if (result.rowCount === 0) {
      const error = new Error("Application not found.");
      error.statusCode = 404;
      throw error;
    }

    await client.query(
      `INSERT INTO application_events
        (application_id, actor_id, event_type, metadata)
       VALUES ($1, $2, 'APPLICATION_DELETED', $3)`,
      [
        id,
        actorId,
        JSON.stringify({ action: "soft_delete" })
      ]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  createApplication,
  getApplications,
  getApplicationById,
  updateApplication,
  softDeleteApplication
};
