import { z } from "zod";

export const assetCreateSchema = z.object({
  assetId: z.string().min(1).optional(),
  drawingId: z.string().min(1).optional(),
  contentType: z.string().min(1).optional(),
  size: z.number().int().positive().optional(),
});
