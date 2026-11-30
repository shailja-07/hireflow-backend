const { z } = require("zod");

const createApplicationSchema = z.object({
  jobId: z.coerce.number().int().positive(),
  candidateName: z.string().trim().min(2).max(150),
  candidateEmail: z.string().trim().email().max(255),
  source: z.string().trim().min(1).max(100),
  notes: z.string().max(5000).optional().default("")
});

const updateApplicationSchema = z.object({
  candidateName: z.string().trim().min(2).max(150).optional(),
  candidateEmail: z.string().trim().email().max(255).optional(),
  source: z.string().trim().min(1).max(100).optional(),
  notes: z.string().max(5000).optional()
}).refine((data) => Object.keys(data).length > 0, {
  message: "At least one field is required"
});

module.exports = {
  createApplicationSchema,
  updateApplicationSchema
};