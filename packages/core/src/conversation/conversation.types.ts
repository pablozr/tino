import type { z } from "zod";
import type { agentActionSchema, conversationEntrySchema } from "./conversation.schema.ts";

export type ConversationEntry = z.infer<typeof conversationEntrySchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
