
const db = require("../../database/db");

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const submitFeedback = async ({
  applicationId,
  interviewerId,
  content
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

    const assignment = await client.query(
      `SELECT id
       FROM application_assignments
       WHERE application_id = $1
         AND interviewer_id = $2`,
      [applicationId, interviewerId]
    );

    if (!assignment.rowCount) {
      throw createError(
        "You are not assigned to this application.",
        403
      );
    }

    const result = await client.query(
      `INSERT INTO feedback
       (application_id, interviewer_id, content)
       VALUES ($1, $2, $3)
       RETURNING id, application_id, interviewer_id,
                 content, created_at`,
      [applicationId, interviewerId, content]
    );

    const feedback = result.rows[0];

    await client.query(
      `INSERT INTO application_events
       (application_id, actor_id, event_type, metadata)
       VALUES ($1, $2, 'FEEDBACK_SUBMITTED', $3)`,
      [
        applicationId,
        interviewerId,
        JSON.stringify({
          feedbackId: feedback.id
        })
      ]
    );

    await client.query("COMMIT");

    return feedback;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const listFeedback = async (applicationId) => {
  const result = await db.query(
    `SELECT
       f.id,
       f.application_id,
       f.interviewer_id,
       f.content,
       f.created_at,
       u.name AS interviewer_name
     FROM feedback f
     JOIN users u ON u.id = f.interviewer_id
     JOIN applications a ON a.id = f.application_id
     WHERE f.application_id = $1
       AND a.deleted_at IS NULL
     ORDER BY f.created_at DESC`,
    [applicationId]
  );

  return result.rows;
};

module.exports = {
  submitFeedback,
  listFeedback
};
