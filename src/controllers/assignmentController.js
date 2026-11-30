
const assignmentService = require("../services/assignmentService");
const { assignmentSchema } = require("../validators/pipelineValidator");

const isValidId = (id) => /^\d+$/.test(String(id));

const list = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const assignments = await assignmentService.listAssignments({
    applicationId: req.params.id,
    user: req.user
  });

  return res.status(200).json({
    success: true,
    data: { assignments }
  });
};

const assign = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const validation = assignmentSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed.",
      errors: validation.error.issues
    });
  }

  const result = await assignmentService.assignInterviewer({
    applicationId: req.params.id,
    interviewerId: validation.data.interviewerId,
    actorId: req.user.id
  });

  return res.status(result.assigned ? 201 : 200).json({
    success: true,
    message: result.assigned
      ? "Interviewer assigned successfully."
      : "Interviewer is already assigned.",
    data: result
  });
};

const unassign = async (req, res) => {
  if (
    !isValidId(req.params.id) ||
    !isValidId(req.params.interviewerId)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid application or interviewer ID."
    });
  }

  const result = await assignmentService.unassignInterviewer({
    applicationId: req.params.id,
    interviewerId: req.params.interviewerId,
    actorId: req.user.id
  });

  return res.status(200).json({
    success: true,
    message: "Interviewer removed successfully.",
    data: result
  });
};

module.exports = {
  list,
  assign,
  unassign
};
