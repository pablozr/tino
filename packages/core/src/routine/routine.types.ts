import type { z } from "zod";
import type { routineDaySchema, routineSchema } from "./routine.schema.ts";

export type RoutineDay = z.infer<typeof routineDaySchema>;
export type Routine = z.infer<typeof routineSchema>;
