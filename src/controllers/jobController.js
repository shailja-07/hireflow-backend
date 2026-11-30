const jobService = require("../services/jobService");
const {
  createJobSchema,
  updateJobSchema
} = require("../validators/jobValidator");

const isValidId = (id) => /^\d+$/.test(id);

const createJob = async (req, res) => {
  const validation = createJobSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: validation.error.issues
    });
  }

  const job = await jobService.createJob({
    ...validation.data,
    createdBy: req.user.id
  });

  return res.status(201).json({
    success: true,
    message: "Job opening created",
    data: { job }
  });
};

const getJobs = async (req, res) => {
  const includeArchived = req.query.includeArchived === "true";

  const jobs = await jobService.getJobs({ includeArchived });

  return res.status(200).json({
    success: true,
    data: { jobs }
  });
};

const getJobById = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid job ID"
    });
  }

  const job = await jobService.findJobById(req.params.id);

  if (!job) {
    return res.status(404).json({
      success: false,
      message: "Job opening not found"
    });
  }

  return res.status(200).json({
    success: true,
    data: { job }
  });
};

const updateJob = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid job ID"
    });
  }

  const validation = updateJobSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: validation.error.issues
    });
  }

  const existingJob = await jobService.findJobById(req.params.id);

  if (!existingJob || existingJob.archived_at) {
    return res.status(404).json({
      success: false,
      message: "Active job opening not found"
    });
  }

  const job = await jobService.updateJob(
    req.params.id,
    validation.data
  );

  return res.status(200).json({
    success: true,
    message: "Job opening updated",
    data: { job }
  });
};

const archiveJob = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid job ID"
    });
  }

  const job = await jobService.archiveJob(req.params.id);

  if (!job) {
    return res.status(404).json({
      success: false,
      message: "Active job opening not found"
    });
  }

  return res.status(200).json({
    success: true,
    message: "Job opening archived",
    data: { job }
  });
};

const restoreJob = async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid job ID"
    });
  }

  const job = await jobService.restoreJob(req.params.id);

  if (!job) {
    return res.status(404).json({
      success: false,
      message: "Archived job opening not found"
    });
  }

  return res.status(200).json({
    success: true,
    message: "Job opening restored",
    data: { job }
  });
};

module.exports = {
  createJob,
  getJobs,
  getJobById,
  updateJob,
  archiveJob,
  restoreJob
};