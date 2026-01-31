import { z } from "zod";

const nameSchema = z.string().trim().min(1).max(120);

export const projectCreateSchema = z.object({
  name: nameSchema,
});

export const projectUpdateSchema = z.object({
  name: nameSchema,
});
