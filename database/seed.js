
require("dotenv").config();

if (process.env.NODE_ENV === "production") {
  throw new Error(
    "The demo seed script is disabled in production because it creates accounts with demo credentials."
  );
}

const bcrypt = require("bcryptjs");
const { getClient } = require("./db");

const getOrCreateUser = async (
  client,
  name,
  email,
  passwordHash,
  role
) => {
  const existing = await client.query(
    `SELECT id, role, is_active
     FROM users
     WHERE LOWER(email) = LOWER($1)`,
    [email]
  );

  if (existing.rowCount > 0) {
    const user = existing.rows[0];

    if (user.role !== role) {
      throw new Error(
        `Existing demo account ${email} has role ${user.role}; expected ${role}.`
      );
    }

    if (!user.is_active) {
      throw new Error(
        `Existing demo account ${email} is inactive. Activate it before seeding.`
      );
    }

    // Preserve existing account details and password.
    return Number(user.id);
  }

  const result = await client.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [name, email, passwordHash, role]
  );

  return Number(result.rows[0].id);
};

const getOrCreateJob = async (
  client,
  title,
  department,
  description,
  recruiterId
) => {
  const existing = await client.query(
    `SELECT id
     FROM job_openings
     WHERE title = $1
       AND department = $2
     LIMIT 1`,
    [title, department]
  );

  if (existing.rowCount > 0) {
    return Number(existing.rows[0].id);
  }

  const result = await client.query(
    `INSERT INTO job_openings
      (title, department, description, created_by)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [title, department, description, recruiterId]
  );

  return Number(result.rows[0].id);
};

const getOrCreateCandidate = async (
  client,
  name,
  email
) => {
  const existing = await client.query(
    `SELECT id
     FROM candidates
     WHERE LOWER(email) = LOWER($1)`,
    [email]
  );

  if (existing.rowCount > 0) {
    return Number(existing.rows[0].id);
  }

  const result = await client.query(
    `INSERT INTO candidates (name, email)
     VALUES ($1, $2)
     RETURNING id`,
    [name, email]
  );

  return Number(result.rows[0].id);
};

const createApplication = async (
  client,
  application,
  recruiterId
) => {
  const candidateId = await getOrCreateCandidate(
    client,
    application.name,
    application.email
  );

  const existing = await client.query(
    `SELECT id
     FROM applications
     WHERE candidate_id = $1
       AND job_id = $2
       AND notes = 'HIREFLOW_DEMO_SEED'
     LIMIT 1`,
    [candidateId, application.jobId]
  );

  if (existing.rowCount > 0) {
    return Number(existing.rows[0].id);
  }

  const appliedAt = new Date(
    Date.now() - application.daysAgo * 86400000
  );

  const stageChangedAt = new Date(
    Date.now() - application.stalledDays * 86400000
  );

  const hiredAt =
    application.stage === "HIRED"
      ? stageChangedAt
      : null;

  const result = await client.query(
    `INSERT INTO applications (
       candidate_id,
       job_id,
       source,
       notes,
       stage,
       rejected_from_stage,
       applied_at,
       stage_changed_at,
       hired_at
     )
     VALUES ($1, $2, $3, 'HIREFLOW_DEMO_SEED',
             $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      candidateId,
      application.jobId,
      application.source,
      application.stage,
      application.rejectedFrom || null,
      appliedAt,
      stageChangedAt,
      hiredAt
    ]
  );

  const applicationId = Number(result.rows[0].id);

  // Record initial application creation.
  await client.query(
    `INSERT INTO application_events
      (application_id, actor_id, event_type, metadata, created_at)
     VALUES ($1, $2, 'APPLICATION_CREATED', $3, $4)`,
    [
      applicationId,
      recruiterId,
      JSON.stringify({ source: application.source }),
      appliedAt
    ]
  );

  // Build historical stage transitions.
  const stages = [
    "APPLIED",
    "SCREENING",
    "INTERVIEW",
    "OFFER",
    "HIRED"
  ];

  const targetStage =
    application.rejectedFrom || application.stage;

  const targetIndex = stages.indexOf(targetStage);

  for (let i = 1; i <= targetIndex; i++) {
    const transitionTime = new Date(
      appliedAt.getTime() +
      (stageChangedAt.getTime() - appliedAt.getTime()) *
      (i / Math.max(targetIndex, 1))
    );

    await client.query(
      `INSERT INTO application_events (
         application_id,
         actor_id,
         event_type,
         old_stage,
         new_stage,
         created_at
       )
       VALUES ($1, $2, 'STAGE_CHANGED', $3, $4, $5)`,
      [
        applicationId,
        recruiterId,
        stages[i - 1],
        stages[i],
        transitionTime
      ]
    );
  }

  if (application.stage === "REJECTED") {
    await client.query(
      `INSERT INTO application_events (
         application_id,
         actor_id,
         event_type,
         old_stage,
         new_stage,
         created_at
       )
       VALUES ($1, $2, 'REJECTED', $3, 'REJECTED', $4)`,
      [
        applicationId,
        recruiterId,
        application.rejectedFrom,
        stageChangedAt
      ]
    );
  }

  return applicationId;
};

const createAssignment = async (
  client,
  applicationId,
  interviewerId
) => {
  await client.query(
    `INSERT INTO application_assignments
      (application_id, interviewer_id)
     VALUES ($1, $2)
     ON CONFLICT (application_id, interviewer_id)
     DO NOTHING`,
    [applicationId, interviewerId]
  );
};

const createInterviewIfMissing = async (
  client,
  applicationId,
  interviewerId,
  daysAhead
) => {
  // Do not create another demo interview if one already
  // exists for this application and interviewer.
  const existing = await client.query(
    `SELECT id
     FROM interviews
     WHERE application_id = $1
       AND interviewer_id = $2
     LIMIT 1`,
    [applicationId, interviewerId]
  );

  if (existing.rowCount > 0) {
    console.log(
      `Interview already exists for application ${applicationId}, interviewer ${interviewerId}.`
    );
    return;
  }

  const scheduledAt = new Date(
    Date.now() + daysAhead * 86400000
  );

  await client.query(
    `INSERT INTO interviews
      (application_id, interviewer_id, scheduled_at)
     VALUES ($1, $2, $3)`,
    [applicationId, interviewerId, scheduledAt]
  );
};

const seedDatabase = async () => {
  let client;
  let transactionStarted = false;

  try {
    client = await getClient();

    await client.query("BEGIN");
    transactionStarted = true;

    const passwordHash = await bcrypt.hash(
      "Demo@12345",
      12
    );

    // USERS

    const recruiterId = await getOrCreateUser(
      client,
      "Demo Recruiter",
      "recruiter@hireflow.demo",
      passwordHash,
      "RECRUITER"
    );

    const interviewer1 = await getOrCreateUser(
      client,
      "Aarav Sharma",
      "interviewer1@hireflow.demo",
      passwordHash,
      "INTERVIEWER"
    );

    const interviewer2 = await getOrCreateUser(
      client,
      "Priya Verma",
      "interviewer2@hireflow.demo",
      passwordHash,
      "INTERVIEWER"
    );

    const interviewer3 = await getOrCreateUser(
      client,
      "Rohan Gupta",
      "interviewer3@hireflow.demo",
      passwordHash,
      "INTERVIEWER"
    );

    // JOB OPENINGS

    const backendJob = await getOrCreateJob(
      client,
      "Backend Developer",
      "Engineering",
      "Node.js, Express and PostgreSQL development.",
      recruiterId
    );

    const salesJob = await getOrCreateJob(
      client,
      "Sales Executive",
      "Sales",
      "Business development and client relationship management.",
      recruiterId
    );

    const supportJob = await getOrCreateJob(
      client,
      "Support Engineer",
      "Support",
      "Technical support and customer issue resolution.",
      recruiterId
    );

    // APPLICATIONS

    const applications = [
      {
        name: "Rahul Mehta",
        email: "rahul@example.com",
        jobId: backendJob,
        stage: "APPLIED",
        source: "LinkedIn",
        daysAgo: 3,
        stalledDays: 3
      },
      {
        name: "Ananya Singh",
        email: "ananya@example.com",
        jobId: backendJob,
        stage: "SCREENING",
        source: "Referral",
        daysAgo: 18,
        stalledDays: 12
      },
      {
        name: "Karan Verma",
        email: "karan@example.com",
        jobId: backendJob,
        stage: "INTERVIEW",
        source: "Careers Page",
        daysAgo: 20,
        stalledDays: 2
      },
      {
        name: "Sneha Kapoor",
        email: "sneha@example.com",
        jobId: backendJob,
        stage: "HIRED",
        source: "LinkedIn",
        daysAgo: 45,
        stalledDays: 2
      },
      {
        name: "Amit Joshi",
        email: "amit@example.com",
        jobId: salesJob,
        stage: "SCREENING",
        source: "Referral",
        daysAgo: 16,
        stalledDays: 14
      },
      {
        name: "Neha Sharma",
        email: "neha@example.com",
        jobId: salesJob,
        stage: "REJECTED",
        rejectedFrom: "INTERVIEW",
        source: "Naukri",
        daysAgo: 25,
        stalledDays: 10
      },
      {
        name: "Vikram Rao",
        email: "vikram@example.com",
        jobId: supportJob,
        stage: "INTERVIEW",
        source: "LinkedIn",
        daysAgo: 12,
        stalledDays: 4
      },
      {
        name: "Isha Malhotra",
        email: "isha@example.com",
        jobId: supportJob,
        stage: "OFFER",
        source: "Careers Page",
        daysAgo: 15,
        stalledDays: 2
      }
    ];

    const applicationIds = [];

    for (const application of applications) {
      const applicationId = await createApplication(
        client,
        application,
        recruiterId
      );

      applicationIds.push(applicationId);
    }

    // INTERVIEWER ASSIGNMENTS

    const assignments = [
      [applicationIds[1], interviewer1],
      [applicationIds[2], interviewer1],
      [applicationIds[2], interviewer2],
      [applicationIds[4], interviewer2],
      [applicationIds[6], interviewer3],
      [applicationIds[7], interviewer1]
    ];

    for (const [applicationId, interviewerId] of assignments) {
      await createAssignment(
        client,
        applicationId,
        interviewerId
      );
    }

    // INTERVIEWS

    const interviewSchedules = [
      [applicationIds[2], interviewer1, 1],
      [applicationIds[2], interviewer2, 2],
      [applicationIds[6], interviewer3, 3]
    ];

    for (const [
      applicationId,
      interviewerId,
      daysAhead
    ] of interviewSchedules) {
      await createInterviewIfMissing(
        client,
        applicationId,
        interviewerId,
        daysAhead
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;

    console.log("");
    console.log("====================================");
    console.log("HireFlow demo data seeded successfully.");
    console.log("====================================");
    console.log("Recruiter: recruiter@hireflow.demo");
    console.log("Interviewers:");
    console.log("  interviewer1@hireflow.demo");
    console.log("  interviewer2@hireflow.demo");
    console.log("  interviewer3@hireflow.demo");
    console.log("Demo password for newly created accounts: Demo@12345");
    console.log("Applications:", applicationIds.length);
    console.log("Assignments:", assignments.length);
    console.log("Interviews checked:", interviewSchedules.length);
    console.log("====================================");

  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Rollback failed:",
          rollbackError.message
        );
      }
    }

    console.error("Seeding failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (client) {
      client.release();
    }
  }
};

seedDatabase().catch((error) => {
  console.error("Unexpected seeding error:", error);
  process.exitCode = 1;
});
