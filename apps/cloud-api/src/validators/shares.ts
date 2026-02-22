import { z } from "zod";

const targetTypeSchema = z.enum(["drawing", "project"]);

export const shareCreateSchema = z.object({
  targetType: targetTypeSchema,
  targetId: z.string().min(1),
  expiresAt: z.string().datetime().optional(),
});

export const shareListQuerySchema = z.object({
  targetType: targetTypeSchema.optional(),
  targetId: z.string().min(1).optional(),
});

export const shareUpdateSchema = z.object({
  expiresAt: z.string().datetime().nullable(),
});
