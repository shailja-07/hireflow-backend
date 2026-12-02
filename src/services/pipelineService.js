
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
       WHERE id = $1
         AND deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (result.rowCount === 0) {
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
      throw createError(
        "Application has already reached the final stage."
      );
    }

    const updateResult = await client.query(
      `UPDATE applications
       SET stage = $1,
           stage_changed_at = NOW(),
           updated_at = NOW(),
           hired_at = CASE
             WHEN $1 = 'HIRED' THEN NOW()
             ELSE NULL
           END
       WHERE id = $2
         AND deleted_at IS NULL
       RETURNING id, stage, stage_changed_at, updated_at`,
      [nextStage, applicationId]
    );

    if (updateResult.rowCount === 0) {
      throw createError("Application could not be updated.", 409);
    }

    await client.query(
      `INSERT INTO application_events
       (
         application_id,
         actor_id,
         event_type,
         old_stage,
         new_stage
       )
       VALUES ($1, $2, 'STAGE_CHANGED', $3, $4)`,
      [applicationId, actorId, currentStage, nextStage]
    );

    await client.query("COMMIT");

    return {
      applicationId: updateResult.rows[0].id,
      oldStage: currentStage,
      newStage: updateResult.rows[0].stage,
      stageChangedAt: updateResult.rows[0].stage_changed_at,
      updatedAt: updateResult.rows[0].updated_at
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
       WHERE id = $1
         AND deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (result.rowCount === 0) {
      throw createError("Application not found.", 404);
    }

    const currentStage = result.rows[0].stage;

    if (currentStage === "REJECTED") {
      throw createError("Application is already rejected.");
    }

    const updateResult = await client.query(
      `UPDATE applications
       SET stage = 'REJECTED',
           rejected_from_stage = $1,
           hired_at = NULL,
           stage_changed_at = NOW(),
           updated_at = NOW()
       WHERE id = $2
         AND deleted_at IS NULL
       RETURNING id, stage, stage_changed_at, updated_at`,
      [currentStage, applicationId]
    );

    if (updateResult.rowCount === 0) {
      throw createError("Application could not be rejected.", 409);
    }

    await client.query(
      `INSERT INTO application_events
       (
         application_id,
         actor_id,
         event_type,
         old_stage,
         new_stage,
         metadata
       )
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
      applicationId: updateResult.rows[0].id,
      oldStage: currentStage,
      newStage: updateResult.rows[0].stage,
      rejectedFromStage: currentStage,
      stageChangedAt: updateResult.rows[0].stage_changed_at,
      updatedAt: updateResult.rows[0].updated_at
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
       WHERE id = $1
         AND deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (result.rowCount === 0) {
      throw createError("Application not found.", 404);
    }

    const application = result.rows[0];

    if (
      application.stage !== "REJECTED" ||
      !application.rejected_from_stage
    ) {
      throw createError(
        "Only rejected applications can be reinstated."
      );
    }

    const previousStage = application.rejected_from_stage;

    const updateResult = await client.query(
      `UPDATE applications
       SET stage = $1,
           rejected_from_stage = NULL,
           stage_changed_at = NOW(),
           updated_at = NOW(),
           hired_at = CASE
             WHEN $1 = 'HIRED' THEN NOW()
             ELSE NULL
           END
       WHERE id = $2
         AND deleted_at IS NULL
       RETURNING id, stage, stage_changed_at, updated_at`,
      [previousStage, applicationId]
    );

    if (updateResult.rowCount === 0) {
      throw createError("Application could not be reinstated.", 409);
    }

    await client.query(
      `INSERT INTO application_events
       (
         application_id,
         actor_id,
         event_type,
         old_stage,
         new_stage
       )
       VALUES ($1, $2, 'REINSTATED', 'REJECTED', $3)`,
      [applicationId, actorId, previousStage]
    );

    await client.query("COMMIT");

    return {
      applicationId: updateResult.rows[0].id,
      oldStage: "REJECTED",
      newStage: updateResult.rows[0].stage,
      restoredStage: updateResult.rows[0].stage,
      stageChangedAt: updateResult.rows[0].stage_changed_at,
      updatedAt: updateResult.rows[0].updated_at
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
