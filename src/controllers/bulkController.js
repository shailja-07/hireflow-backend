
const pipelineService = require("../services/pipelineService");

const validateApplicationIds = (ids) => {
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.length <= 100 &&
    ids.every(
      id => Number.isSafeInteger(id) && id > 0
    ) &&
    new Set(ids).size === ids.length
  );
};

const processBulkAction = async ({
  applicationIds,
  action,
  actorId,
  reason
}) => {
  const results = [];

  for (const applicationId of applicationIds) {
    try {
      let data;

      if (action === "ADVANCE") {
        data = await pipelineService.advanceApplication({
          applicationId,
          actorId
        });
      } else {
        data = await pipelineService.rejectApplication({
          applicationId,
          actorId,
          reason
        });
      }

      results.push({
        applicationId,
        success: true,
        data
      });
    } catch (error) {
      results.push({
        applicationId,
        success: false,
        error: error.message || "Operation failed."
      });
    }
  }

  const successful = results.filter(
    item => item.success
  ).length;

  const failed = results.length - successful;

  return {
    action,
    total: results.length,
    successful,
    failed,
    results
  };
};

const bulkAdvance = async (req, res) => {
  const { applicationIds } = req.body;

  if (!validateApplicationIds(applicationIds)) {
    return res.status(400).json({
      success: false,
      message:
        "Provide 1–100 unique positive integer application IDs."
    });
  }

  const result = await processBulkAction({
    applicationIds,
    action: "ADVANCE",
    actorId: req.user.id
  });

  return res.status(200).json({
    success: true,
    message: "Bulk advancement processing completed.",
    data: result
  });
};

const bulkReject = async (req, res) => {
  const { applicationIds, reason } = req.body;

  if (!validateApplicationIds(applicationIds)) {
    return res.status(400).json({
      success: false,
      message:
        "Provide 1–100 unique positive integer application IDs."
    });
  }

  if (
    reason !== undefined &&
    (
      typeof reason !== "string" ||
      reason.trim().length > 1000
    )
  ) {
    return res.status(400).json({
      success: false,
      message: "Reason must not exceed 1000 characters."
    });
  }

  const result = await processBulkAction({
    applicationIds,
    action: "REJECT",
    actorId: req.user.id,
    reason: reason?.trim() || null
  });

  return res.status(200).json({
    success: true,
    message: "Bulk rejection processing completed.",
    data: result
  });
};




const db = require("../../database/db");

const escapeCsvCell = (value) => {
  if (value === null || value === undefined) {
    return '""';
  }

  let text = String(value);

  // Prevent spreadsheet formula injection.
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) {
    text = "'" + text;
  }

  if (/^[\t\r\n]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
};

const exportApplications = async (req, res) => {
  const result = await db.query(`
    SELECT
      a.id AS application_id,
      c.name AS candidate_name,
      c.email AS candidate_email,
      j.title AS job_title,
      j.department,
      a.source,
      a.stage,
      a.applied_at,
      a.updated_at

    FROM applications a

    JOIN candidates c
      ON c.id = a.candidate_id

    JOIN job_openings j
      ON j.id = a.job_id

    WHERE a.deleted_at IS NULL
      AND a.stage NOT IN ('HIRED', 'REJECTED')

    ORDER BY a.applied_at DESC, a.id DESC
  `);

  const headers = [
    "Application ID",
    "Candidate Name",
    "Candidate Email",
    "Job Title",
    "Department",
    "Source",
    "Current Stage",
    "Applied At",
    "Last Updated"
  ];

  const rows = result.rows.map(application => [
    application.application_id,
    application.candidate_name,
    application.candidate_email,
    application.job_title,
    application.department,
    application.source,
    application.stage,
    application.applied_at?.toISOString(),
    application.updated_at?.toISOString()
  ]);

  const csv = [
    headers,
    ...rows
  ]
    .map(row => row.map(escapeCsvCell).join(","))
    .join("\r\n");

  const filename = `hireflow-applications-${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;

  res.setHeader(
    "Content-Type",
    "text/csv; charset=utf-8"
  );

  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename}"`
  );

  res.setHeader(
    "Cache-Control",
    "no-store"
  );

  return res.status(200).send("\uFEFF" + csv);
};



module.exports = {
  bulkAdvance,
  bulkReject,
  exportApplications
};

