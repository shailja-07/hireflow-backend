
const alertService = require("../services/alertService");

const VALID_STAGES = [
  "APPLIED",
  "SCREENING",
  "INTERVIEW",
  "OFFER"
];

const getStalledAlerts = async (req, res) => {
  const stage = req.query.stage
    ? String(req.query.stage).toUpperCase()
    : null;

  if (stage && !VALID_STAGES.includes(stage)) {
    return res.status(400).json({
      success: false,
      message: "Invalid stage filter."
    });
  }

  const alerts = await alertService.getStalledAlerts(stage);

  return res.status(200).json({
    success: true,
    data: {
      count: alerts.length,
      alerts
    }
  });
};

const getStalledAlertCount = async (req, res) => {
  const count = await alertService.getStalledAlertCount();

  return res.status(200).json({
    success: true,
    data: { count }
  });
};

const dismissStalledAlert = async (req, res) => {
  const { applicationId } = req.params;

  if (!/^[1-9]\d*$/.test(applicationId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const result = await alertService.dismissStalledAlert(
    applicationId,
    req.user.id
  );

  if (result.status === "not_found") {
    return res.status(404).json({
      success: false,
      message: "Application not found."
    });
  }

  if (result.status === "not_stalled") {
    return res.status(409).json({
      success: false,
      message: "This application is not currently eligible for a stalled alert."
    });
  }

  if (result.status === "already_dismissed") {
    return res.status(409).json({
      success: false,
      message: "This stalled alert has already been dismissed."
    });
  }

  return res.status(200).json({
    success: true,
    message: "Stalled alert dismissed successfully.",
    data: result.dismissal
  });
};

module.exports = {
  getStalledAlerts,
  getStalledAlertCount,
  dismissStalledAlert
};
