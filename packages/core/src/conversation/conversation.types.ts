import type { z } from "zod";
import type { activityStepSchema, agentActionSchema, conversationEntrySchema, stepKindSchema } from "./conversation.schema.ts";

export type ConversationEntry = z.infer<typeof conversationEntrySchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
export type ActivityStep = z.infer<typeof activityStepSchema>;
export type StepKind = z.infer<typeof stepKindSchema>;
