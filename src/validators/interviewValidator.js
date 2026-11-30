
const { z } = require("zod");

const createInterviewSchema = z.object({
  interviewerId: z.coerce
    .number()
    .int()
    .positive("A valid interviewer ID is required."),

  scheduledAt: z.string().datetime({
    offset: true,
    message: "A valid ISO date and time with timezone is required."
  }).refine(
    value => new Date(value).getTime() > Date.now(),
    "Interview must be scheduled in the future."
  )
});

const updateInterviewSchema = z.object({
  scheduledAt: z.string().datetime({
    offset: true
  }).optional(),

  status: z.enum([
    "CANCELLED",
    "COMPLETED"
  ]).optional()
}).strict().refine(
  value => Object.keys(value).length > 0,
  {
    message: "Provide at least one field to update."
  }
).refine(
  value => {
    if (value.scheduledAt) {
      return new Date(value.scheduledAt).getTime() > Date.now();
    }
    return true;
  },
  {
    message: "Interview must be rescheduled for a future date."
  }
).refine(
  value => !(value.status === "CANCELLED" && value.scheduledAt),
  {
    message: "Cancel and reschedule must be separate operations."
  }
);

module.exports = {
  createInterviewSchema,
  updateInterviewSchema
};
