
const db = require("../../database/db");

const STAGES = [
  "APPLIED",
  "SCREENING",
  "INTERVIEW",
  "OFFER",
  "HIRED"
];

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const advanceApplication = async ({ applicationId, actorId }) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT id, stage
       FROM applications
       WHERE id = $1 AND deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (!result.rowCount) {
      throw createError("Application not found.", 404);
    }

    const currentStage = result.rows[0].stage;

    if (currentStage === "REJECTED") {
      throw createError(
        "Rejected applications must be reinstated before advancing."
      );
    }

    const currentIndex = STAGES.indexOf(currentStage);
    const nextStage = STAGES[currentIndex + 1];

    if (!nextStage) {
      throw createError("Application has already reached the final stage.");
    }

    await client.query(
      `UPDATE applications
       SET stage = $1::application_stage,
           stage_changed_at = NOW(),
           hired_at = CASE
             WHEN $1::application_stage = 'HIRED'::application_stage
             THEN NOW()
             ELSE NULL
           END
       WHERE id = $2`,
      [nextStage, applicationId]
    );

    await client.query(
      `INSERT INTO application_events
       (application_id, actor_id, event_type, old_stage, new_stage)
       VALUES ($1, $2, 'STAGE_CHANGED', $3, $4)`,
      [applicationId, actorId, currentStage, nextStage]
    );

    await client.query("COMMIT");

    return {
      applicationId,
      oldStage: currentStage,
      newStage: nextStage
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const rejectApplication = async ({
  applicationId,
  actorId,
  reason
}) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT id, stage
       FROM applications
       WHERE id = $1 AND deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (!result.rowCount) {
      throw createError("Application not found.", 404);
    }

    const currentStage = result.rows[0].stage;

    if (currentStage === "REJECTED") {
      throw createError("Application is already rejected.");
    }

    await client.query(
      `UPDATE applications
       SET stage = 'REJECTED',
           rejected_from_stage = $1,
           hired_at = NULL,
           stage_changed_at = NOW()
       WHERE id = $2`,
      [currentStage, applicationId]
    );

    await client.query(
      `INSERT INTO application_events
       (application_id, actor_id, event_type,
        old_stage, new_stage, metadata)
       VALUES ($1, $2, 'REJECTED', $3, 'REJECTED', $4)`,
      [
        applicationId,
        actorId,
        currentStage,
        JSON.stringify({ reason: reason || null })
      ]
    );

    await client.query("COMMIT");

    return {
      applicationId,
      rejectedFromStage: currentStage
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const reinstateApplication = async ({
  applicationId,
  actorId
}) => {
  const client = await db.getClient();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT id, stage, rejected_from_stage
       FROM applications
       WHERE id = $1 AND deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (!result.rowCount) {
      throw createError("Application not found.", 404);
    }

    const application = result.rows[0];

    if (
      application.stage !== "REJECTED" ||
      !application.rejected_from_stage
    ) {
      throw createError("Only rejected applications can be reinstated.");
    }

    const previousStage = application.rejected_from_stage;

    await client.query(
      `UPDATE applications
       SET stage = $1::application_stage,
           rejected_from_stage = NULL,
           stage_changed_at = NOW(),
           hired_at = CASE
             WHEN $1::application_stage = 'HIRED'::application_stage
             THEN NOW()
             ELSE NULL
           END
       WHERE id = $2`,
      [previousStage, applicationId]
    );

    await client.query(
      `INSERT INTO application_events
       (application_id, actor_id, event_type,
        old_stage, new_stage)
       VALUES ($1, $2, 'REINSTATED', 'REJECTED', $3)`,
      [applicationId, actorId, previousStage]
    );

    await client.query("COMMIT");

    return {
      applicationId,
      restoredStage: previousStage
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  advanceApplication,
  rejectApplication,
  reinstateApplication
};
