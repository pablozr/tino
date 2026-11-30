import type { z } from "zod";
import type { agentActionSchema, appLinkSchema, conversationEntrySchema } from "./conversation.schema.ts";

export type ConversationEntry = z.infer<typeof conversationEntrySchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
export type AppLink = z.infer<typeof appLinkSchema>;
