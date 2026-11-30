
const db = require("../../database/db");

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createInterview = async ({
  applicationId,
  interviewerId,
  scheduledAt,
  actorId
}) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const application = await client.query(
      `SELECT id, stage
       FROM applications
       WHERE id = $1
         AND deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (!application.rowCount) {
      throw createError("Application not found.", 404);
    }

    if (application.rows[0].stage !== "INTERVIEW") {
      throw createError(
        "Interviews can only be scheduled for applications in the INTERVIEW stage."
      );
    }

    const interviewer = await client.query(
      `SELECT id
       FROM users
       WHERE id = $1
         AND role = 'INTERVIEWER'
         AND is_active = TRUE`,
      [interviewerId]
    );

    if (!interviewer.rowCount) {
      throw createError(
        "Interviewer account is invalid or inactive."
      );
    }

    const assignment = await client.query(
      `SELECT id
       FROM application_assignments
       WHERE application_id = $1
         AND interviewer_id = $2`,
      [applicationId, interviewerId]
    );

    if (!assignment.rowCount) {
      throw createError(
        "The selected interviewer must be assigned to this application."
      );
    }

    const interviewResult = await client.query(
      `INSERT INTO interviews (
         application_id,
         interviewer_id,
         scheduled_at
       )
       VALUES ($1, $2, $3)
       RETURNING *`,
      [applicationId, interviewerId, scheduledAt]
    );

    const interview = interviewResult.rows[0];

    await client.query(
      `INSERT INTO application_events (
         application_id,
         actor_id,
         event_type,
         metadata
       )
       VALUES ($1, $2, 'INTERVIEW_SCHEDULED', $3)`,
      [
        applicationId,
        actorId,
        JSON.stringify({
          interviewId: interview.id,
          interviewerId,
          scheduledAt
        })
      ]
    );

    await client.query("COMMIT");

    return interview;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const getInterviews = async (user) => {
  const values = [];
  let accessCondition = "";

  if (user.role === "INTERVIEWER") {
    values.push(user.id);

    accessCondition = `
      AND i.interviewer_id = $1
      AND EXISTS (
        SELECT 1
        FROM application_assignments aa
        WHERE aa.application_id = i.application_id
          AND aa.interviewer_id = $1
      )
    `;
  }

  const result = await db.query(
    `SELECT
       i.id,
       i.application_id,
       i.interviewer_id,
       i.scheduled_at,
       i.status,
       i.created_at,
       i.updated_at,

       u.name AS interviewer_name,
       u.email AS interviewer_email,

       c.name AS candidate_name,
       c.email AS candidate_email,

       j.title AS job_title,
       j.department,

       a.stage AS application_stage

     FROM interviews i

     JOIN applications a
       ON a.id = i.application_id

     JOIN candidates c
       ON c.id = a.candidate_id

     JOIN job_openings j
       ON j.id = a.job_id

     JOIN users u
       ON u.id = i.interviewer_id

     WHERE a.deleted_at IS NULL
       ${accessCondition}

     ORDER BY i.scheduled_at ASC`,
    values
  );

  return result.rows;
};

const updateInterview = async ({
  id,
  fields,
  user
}) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT
         i.*,
         a.stage AS application_stage,
         a.deleted_at

       FROM interviews i

       JOIN applications a
         ON a.id = i.application_id

       WHERE i.id = $1

       FOR UPDATE OF a, i`,
      [id]
    );

    if (
      !result.rowCount ||
      result.rows[0].deleted_at
    ) {
      throw createError("Interview not found.", 404);
    }

    const current = result.rows[0];

    if (current.status !== "SCHEDULED") {
      throw createError(
        "Only scheduled interviews can be updated."
      );
    }

    let newStatus = current.status;
    let newScheduledAt = current.scheduled_at;

    if (user.role === "INTERVIEWER") {
      if (
        String(current.interviewer_id) !== String(user.id)
      ) {
        throw createError(
          "You can only update your own interviews.",
          403
        );
      }

      if (
        fields.status !== "COMPLETED" ||
        fields.scheduledAt !== undefined
      ) {
        throw createError(
          "Interviewers can only mark their assigned interviews as completed."
        );
      }

      const assignment = await client.query(
        `SELECT id
         FROM application_assignments
         WHERE application_id = $1
           AND interviewer_id = $2`,
        [current.application_id, user.id]
      );

      if (!assignment.rowCount) {
        throw createError(
          "You are no longer assigned to this application.",
          403
        );
      }

      newStatus = "COMPLETED";
    } else if (user.role === "RECRUITER") {
      if (fields.status === "COMPLETED") {
        throw createError(
          "Only the assigned interviewer can complete an interview."
        );
      }

      if (fields.status) {
        newStatus = fields.status;
      }

      if (fields.scheduledAt) {
        newScheduledAt = fields.scheduledAt;
      }
    } else {
      throw createError("Unauthorized.", 403);
    }

    const updatedResult = await client.query(
      `UPDATE interviews
       SET scheduled_at = $1,
           status = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [newScheduledAt, newStatus, id]
    );

    await client.query(
      `INSERT INTO application_events (
         application_id,
         actor_id,
         event_type,
         metadata
       )
       VALUES ($1, $2, 'INTERVIEW_UPDATED', $3)`,
      [
        current.application_id,
        user.id,
        JSON.stringify({
          interviewId: id,
          previousStatus: current.status,
          newStatus,
          previousScheduledAt: current.scheduled_at,
          newScheduledAt
        })
      ]
    );

    await client.query("COMMIT");

    return updatedResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  createInterview,
  getInterviews,
  updateInterview
};
