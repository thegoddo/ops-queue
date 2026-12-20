import { z } from "zod";

export const createRequestSchema = z.object({
  title: z.string().trim().min(3).max(120),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  skill: z.enum(["api", "ui", "data", "security"]),
  effortPoints: z.number().int().min(1).max(5),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
