import { z } from "zod";

export const modelRoleSchema = z.enum(["session", "chat", "research", "author", "grader", "judge"]);

export const modelNameSchema = z.union([
  z.enum(["haiku", "sonnet", "opus", "fable", "default"]),
  z.string().regex(/^claude-[a-z0-9.-]+$/, "modelo deve ser um apelido conhecido ou um id claude-*"),
]);

export const modelConfigSchema = z.object({
  session: modelNameSchema,
  chat: modelNameSchema,
  research: modelNameSchema,
  author: modelNameSchema,
  authorMapPartial: modelNameSchema.optional(),
  grader: modelNameSchema,
  judge: modelNameSchema,
});
