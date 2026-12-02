
const pipelineService = require("../services/pipelineService");

const isValidId = (id) => /^\d+$/.test(String(id));

const advance = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const data = await pipelineService.advanceApplication({
    applicationId: req.params.id,
    actorId: req.user.id
  });

  return res.status(200).json({
    success: true,
    message: "Application advanced successfully.",
    data
  });
};

const reject = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const reason = req.body?.reason === undefined
    ? null
    : req.body.reason;

  if (
    reason !== null &&
    (typeof reason !== "string" ||
      reason.trim().length > 1000)
  ) {
    return res.status(400).json({
      success: false,
      message: "Reason must be a string of at most 1000 characters."
    });
  }

  const data = await pipelineService.rejectApplication({
    applicationId: req.params.id,
    actorId: req.user.id,
    reason: reason?.trim() || null
  });

  return res.status(200).json({
    success: true,
    message: "Application rejected successfully.",
    data
  });
};

const reinstate = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const data = await pipelineService.reinstateApplication({
    applicationId: req.params.id,
    actorId: req.user.id
  });

  return res.status(200).json({
    success: true,
    message: "Application reinstated successfully.",
    data
  });
};

module.exports = {
  advance,
  reject,
  reinstate
};
