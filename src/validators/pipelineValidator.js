
const { z } = require("zod");

const feedbackSchema = z.object({
  content: z
    .string()
    .trim()
    .min(3, "Feedback must contain at least 3 characters.")
    .max(5000, "Feedback cannot exceed 5000 characters.")
});

const assignmentSchema = z.object({
  interviewerId: z.coerce
    .number()
    .int()
    .positive("A valid interviewer ID is required.")
});

module.exports = {
  feedbackSchema,
  assignmentSchema
};
