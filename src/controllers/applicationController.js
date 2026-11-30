const applicationService = require("../services/applicationService");

const {
  createApplicationSchema,
  updateApplicationSchema
} = require("../validators/applicationValidator");

const isValidId = (id) => /^\d+$/.test(id);

const createApplication = async (req, res) => {
  const validation = createApplicationSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: validation.error.issues
    });
  }

  const applicationId = await applicationService.createApplication({
    ...validation.data,
    actorId: req.user.id
  });

  const application = await applicationService.getApplicationById(
    applicationId,
    req.user
  );

  return res.status(201).json({
    success: true,
    message: "Application created",
    data: { application }
  });
};

const getApplications = async (req, res) => {
  const {
    search = "",
    jobId,
    stage,
    source,
    sortBy = "appliedAt",
    order = "desc"
  } = req.query;

  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 10);

  if (
    !Number.isInteger(page) ||
    !Number.isInteger(limit) ||
    page < 1 ||
    limit < 1 ||
    limit > 100
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid pagination parameters"
    });
  }

  if (jobId && !/^\d+$/.test(jobId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid job ID"
    });
  }

  const validStages = [
    "APPLIED",
    "SCREENING",
    "INTERVIEW",
    "OFFER",
    "HIRED",
    "REJECTED"
  ];

  if (stage && !validStages.includes(stage)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application stage"
    });
  }

  if (!["appliedAt", "stage", "updatedAt"].includes(sortBy)) {
    return res.status(400).json({
      success: false,
      message: "Invalid sort field"
    });
  }

  if (!["asc", "desc"].includes(order)) {
    return res.status(400).json({
      success: false,
      message: "Invalid sort order"
    });
  }

  const result = await applicationService.getApplications({
    user: req.user,
    search: String(search).trim(),
    jobId,
    stage,
    source,
    sortBy,
    order,
    page,
    limit
  });

  return res.status(200).json({
    success: true,
    data: result
  });
};

const getApplicationById = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID"
    });
  }

  const application = await applicationService.getApplicationById(
    req.params.id,
    req.user
  );

  if (!application) {
    return res.status(404).json({
      success: false,
      message: "Application not found"
    });
  }

  return res.status(200).json({
    success: true,
    data: { application }
  });
};

const updateApplication = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID"
    });
  }

  const validation = updateApplicationSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: validation.error.issues
    });
  }

  await applicationService.updateApplication({
    id: req.params.id,
    fields: validation.data,
    actorId: req.user.id
  });

  const application = await applicationService.getApplicationById(
    req.params.id,
    req.user
  );

  return res.status(200).json({
    success: true,
    message: "Application updated",
    data: { application }
  });
};

const deleteApplication = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid application ID"
    });
  }

  await applicationService.softDeleteApplication(
    req.params.id,
    req.user.id
  );

  return res.status(200).json({
    success: true,
    message: "Application deleted",
    data: { id: req.params.id }
  });
};

module.exports = {
  createApplication,
  getApplications,
  getApplicationById,
  updateApplication,
  deleteApplication
};