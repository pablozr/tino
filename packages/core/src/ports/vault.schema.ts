import { z } from "zod";

export const vaultTopicSchema = z.enum(["today", "sessions", "courses", "progress", "profile", "plan", "conversation"]);

export const vaultIssueSchema = z.object({ path: z.string(), message: z.string() });
