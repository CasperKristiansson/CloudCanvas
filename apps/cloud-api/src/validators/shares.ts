import { z } from "zod";

export const shareCreateSchema = z.object({
  targetType: z.enum(["drawing", "project"]),
  targetId: z.string().min(1),
  expiresAt: z.string().datetime().optional(),
});
