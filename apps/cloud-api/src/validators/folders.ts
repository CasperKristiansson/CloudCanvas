import { z } from "zod";

const nameSchema = z.string().trim().min(1).max(120);

export const folderCreateSchema = z.object({
  name: nameSchema,
  projectId: z.string().min(1),
  parentId: z.string().min(1).optional(),
});

export const folderUpdateSchema = z.object({
  name: nameSchema,
});

export const folderListQuerySchema = z.object({
  projectId: z.string().min(1).optional(),
  parentId: z.string().min(1).optional(),
});
