
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const config = require("./config/config");
const { testConnection } = require("../database/db");

const asyncHandler = require("./utils/asyncHandler");
const originProtection = require("./middleware/originProtection");

const {
  notFound,
  errorHandler,
} = require("./middleware/errorMiddleware");

const authRoutes = require("./routes/authRoutes");
const jobRoutes = require("./routes/jobRoutes");
const applicationRoutes = require("./routes/applicationRoutes");

const pipelineRoutes = require("./routes/pipelineRoutes");
const assignmentRoutes = require("./routes/assignmentRoutes");
const feedbackRoutes = require("./routes/feedbackRoutes");

const interviewRoutes = require("./routes/interviewRoutes");
const historyRoutes = require("./routes/historyRoutes");

const dashboardRoutes = require("./routes/dashboardRoutes");
const bulkRoutes = require("./routes/bulkRoutes");
const alertRoutes = require("./routes/alertRoutes");

const app = express();

if (config.nodeEnv === "production") {
  app.set("trust proxy", 1);
}

app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));

app.use(
  express.urlencoded({
    extended: true,
    limit: "1mb",
  })
);

app.use(cookieParser());

app.use(originProtection);

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "HireFlow API is running",
  });
});

app.get(
  "/api/health",
  asyncHandler(async (req, res) => {
    await testConnection();

    res.status(200).json({
      success: true,
      message: "HireFlow API and database are healthy",
    });
  })
);

app.use("/api/auth", authRoutes);

app.use("/api/jobs", jobRoutes);

// Register specific bulk routes before generic application ID routes.
app.use("/api/applications", bulkRoutes);

app.use("/api/applications", applicationRoutes);

app.use("/api/pipeline", pipelineRoutes);

app.use("/api", assignmentRoutes);

app.use("/api", feedbackRoutes);

app.use("/api/interviews", interviewRoutes);

app.use("/api", historyRoutes);

app.use("/api/dashboard", dashboardRoutes);

app.use("/api/alerts", alertRoutes);

app.use(notFound);

app.use(errorHandler);

const startServer = async () => {
  await testConnection();

  return app.listen(config.port, () => {
    console.log(
      `HireFlow server running on port ${config.port}`
    );
  });
};

if (require.main === module) {
  startServer().catch((error) => {
    console.error(
      "Failed to start HireFlow:",
      error.message
    );

    process.exit(1);
  });
}

module.exports = {
  app,
  startServer,
};
