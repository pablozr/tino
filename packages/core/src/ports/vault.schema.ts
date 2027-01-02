import { z } from "zod";

export const vaultTopicSchema = z.enum(["today", "sessions", "courses", "progress", "profile", "plan", "routine", "conversation", "discoveries", "directions", "assessments", "reviews", "saved", "steps"]);

export const vaultIssueSchema = z.object({ path: z.string(), message: z.string() });

/** Um arquivo modificado há menos que isso pode mudar de novo sem alterar o mtime (resolução do sistema de arquivos). */
export const MTIME_SETTLE_MS = 2000;
