import { z } from "zod";
import { courseIdSchema } from "../shared/id.schema.ts";

export const studiesSchema = z.object({
  version: z.literal(1),
  archived: z.array(courseIdSchema),
});
