import type { z } from "zod";
import type { subagentPromptSchema, subagentRecordingSchema } from "./subagent-recording.schema.ts";

export type SubagentPrompt = z.infer<typeof subagentPromptSchema>;
export type SubagentRecording = z.infer<typeof subagentRecordingSchema>;
