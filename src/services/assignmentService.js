
const db = require("../../database/db");

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const assignInterviewer = async ({
  applicationId,
  interviewerId,
  actorId
}) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const application = await client.query(
      `SELECT id
       FROM applications
       WHERE id = $1 AND deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (!application.rowCount) {
      throw createError("Application not found.", 404);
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
        "Only active interviewer accounts can be assigned."
      );
    }

    const result = await client.query(
      `INSERT INTO application_assignments
       (application_id, interviewer_id)
       VALUES ($1, $2)
       ON CONFLICT (application_id, interviewer_id)
       DO NOTHING
       RETURNING id`,
      [applicationId, interviewerId]
    );

    const assigned = result.rowCount > 0;

    if (assigned) {
      await client.query(
        `INSERT INTO application_events
         (application_id, actor_id, event_type, metadata)
         VALUES ($1, $2, 'INTERVIEWER_ASSIGNED', $3)`,
        [
          applicationId,
          actorId,
          JSON.stringify({
            interviewerId
          })
        ]
      );
    }

    await client.query("COMMIT");

    return {
      applicationId,
      interviewerId,
      assigned
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const unassignInterviewer = async ({
  applicationId,
  interviewerId,
  actorId
}) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const application = await client.query(
      `SELECT id
       FROM applications
       WHERE id = $1 AND deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (!application.rowCount) {
      throw createError("Application not found.", 404);
    }

    const scheduledInterview = await client.query(
      `SELECT id
       FROM interviews
       WHERE application_id = $1
         AND interviewer_id = $2
         AND status = 'SCHEDULED'
       LIMIT 1`,
      [applicationId, interviewerId]
    );

    if (scheduledInterview.rowCount) {
      throw createError(
        "Cannot remove this interviewer while they have a scheduled interview. Cancel or reassign the interview first."
      );
    }

    const result = await client.query(
      `DELETE FROM application_assignments
       WHERE application_id = $1
         AND interviewer_id = $2
       RETURNING id`,
      [applicationId, interviewerId]
    );

    if (!result.rowCount) {
      throw createError("Interviewer assignment not found.", 404);
    }

    await client.query(
      `INSERT INTO application_events
       (application_id, actor_id, event_type, metadata)
       VALUES ($1, $2, 'INTERVIEWER_UNASSIGNED', $3)`,
      [
        applicationId,
        actorId,
        JSON.stringify({
          interviewerId
        })
      ]
    );

    await client.query("COMMIT");

    return {
      applicationId,
      interviewerId,
      unassigned: true
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};


const listAssignments = async ({ applicationId, user }) => {
  const application = await db.query(
    `SELECT id
     FROM applications
     WHERE id = $1 AND deleted_at IS NULL`,
    [applicationId]
  );

  if (!application.rowCount) {
    throw createError("Application not found.", 404);
  }

  const values = [applicationId];
  let accessCondition = "";

  if (user.role === "INTERVIEWER") {
    values.push(user.id);

    accessCondition = `
      AND EXISTS (
        SELECT 1
        FROM application_assignments own
        WHERE own.application_id = a.id
          AND own.interviewer_id = $2
      )
    `;
  }

  const result = await db.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       aa.assigned_at
     FROM applications a
     JOIN application_assignments aa
       ON aa.application_id = a.id
     JOIN users u
       ON u.id = aa.interviewer_id
     WHERE a.id = $1
       AND a.deleted_at IS NULL
       ${accessCondition}
     ORDER BY u.name`,
    values
  );

  if (
    user.role === "INTERVIEWER" &&
    result.rowCount === 0
  ) {
    throw createError(
      "You are not assigned to this application.",
      403
    );
  }

  return result.rows;
};


module.exports = {
  assignInterviewer,
  unassignInterviewer,
  listAssignments
};
