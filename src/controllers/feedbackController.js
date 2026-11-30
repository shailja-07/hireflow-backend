
const feedbackService = require("../services/feedbackService");
const { feedbackSchema } = require("../validators/pipelineValidator");

const isValidId = (id) => /^\d+$/.test(String(id));

const list = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const feedback = await feedbackService.listFeedback(
    req.params.id
  );

  return res.status(200).json({
    success: true,
    data: { feedback }
  });
};

const submit = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID."
    });
  }

  const validation = feedbackSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed.",
      errors: validation.error.issues
    });
  }

  const feedback = await feedbackService.submitFeedback({
    applicationId: req.params.id,
    interviewerId: req.user.id,
    content: validation.data.content
  });

  return res.status(201).json({
    success: true,
    message: "Feedback submitted successfully.",
    data: { feedback }
  });
};

module.exports = {
  list,
  submit
};
