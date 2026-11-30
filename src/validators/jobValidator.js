const { z } = require("zod");

const createJobSchema = z.object({
  title: z.string().trim().min(2).max(200),
  department: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10)
});

const updateJobSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  department: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(10).optional(),
  status: z.enum(["OPEN", "CLOSED"]).optional()
}).refine((data) => Object.keys(data).length > 0, {
  message: "At least one field is required"
});

module.exports = {
  createJobSchema,
  updateJobSchema
};