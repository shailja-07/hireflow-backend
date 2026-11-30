
const db = require("../../database/db");

const historyService = require("../services/historyService");

const isValidId = (id) => /^\d+$/.test(String(id));

const getHistory = async (req, res) => {
  const applicationId = req.params.id;

  if (!isValidId(applicationId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const values = [applicationId];

  let accessCondition = "";

  if (req.user.role === "INTERVIEWER") {
    values.push(req.user.id);

    accessCondition = `
      AND a.deleted_at IS NULL

      AND EXISTS (
        SELECT 1
        FROM application_assignments aa

        WHERE aa.application_id = a.id
          AND aa.interviewer_id = $2
      )
    `;
  }

  const application = await db.query(
    `SELECT a.id
     FROM applications a
     WHERE a.id = $1
     ${accessCondition}`,
    values
  );

  if (!application.rowCount) {
    return res.status(404).json({
      success: false,
      message: "Application not found or access denied."
    });
  }

  const history = await historyService.getApplicationHistory(
    applicationId
  );

  return res.status(200).json({
    success: true,
    data: {
      applicationId,
      totalEvents: history.length,
      history
    }
  });
};

module.exports = {
  getHistory
};
