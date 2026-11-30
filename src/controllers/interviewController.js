
const interviewService = require("../services/interviewService");

const {
  createInterviewSchema,
  updateInterviewSchema
} = require("../validators/interviewValidator");

const isValidId = (id) => /^\d+$/.test(String(id));

const create = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const validation = createInterviewSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed.",
      errors: validation.error.issues
    });
  }

  const interview = await interviewService.createInterview({
    applicationId: req.params.id,
    interviewerId: validation.data.interviewerId,
    scheduledAt: validation.data.scheduledAt,
    actorId: req.user.id
  });

  return res.status(201).json({
    success: true,
    message: "Interview scheduled successfully.",
    data: { interview }
  });
};

const list = async (req, res) => {
  const interviews = await interviewService.getInterviews(
    req.user
  );

  return res.status(200).json({
    success: true,
    data: { interviews }
  });
};

const update = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid interview ID."
    });
  }

  const validation = updateInterviewSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed.",
      errors: validation.error.issues
    });
  }

  const interview = await interviewService.updateInterview({
    id: req.params.id,
    fields: validation.data,
    user: req.user
  });

  return res.status(200).json({
    success: true,
    message: "Interview updated successfully.",
    data: { interview }
  });
};

module.exports = {
  create,
  list,
  update
};
