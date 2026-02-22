import { z } from "zod";

const titleSchema = z.string().trim().min(1).max(200);
const tagSchema = z.string().trim().min(1).max(32);

export const drawingCreateSchema = z.object({
  title: titleSchema,
  projectId: z.string().min(1),
  // Root drawings are represented as `null` in our system.
  folderId: z.string().min(1).nullable().optional(),
  tags: z.array(tagSchema).optional(),
});

export const drawingUpdateSchema = z.object({
  title: titleSchema.optional(),
  projectId: z.string().min(1).optional(),
  folderId: z.string().min(1).nullable().optional(),
  tags: z.array(tagSchema).optional(),
  isFavorite: z.boolean().optional(),
  lastOpenedAt: z.string().datetime().nullable().optional(),
});

export const drawingListQuerySchema = z.object({
  projectId: z.string().min(1).optional(),
  tag: z.string().min(1).optional(),
  q: z.string().min(1).optional(),
});

export const drawingContentSchema = z.object({
  version: z.number().int().nonnegative().optional(),
  content: z.unknown().optional(),
});
