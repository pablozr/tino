import { z } from "zod";
import type { LanguageValue as Language } from "../api/language.schema.ts";
import { coreMessages, coreText } from "../messages.ts";
import { courseIdSchema, isoDateTimeSchema } from "../shared/id.schema.ts";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";
import { tutorErrorKindSchema } from "../session/session.schema.ts";

export const appLinkSchema = z.discriminatedUnion("screen", [
  lessonRefSchema.extend({ screen: z.literal("lesson") }),
  z.object({ screen: z.literal("today") }),
  z.object({ screen: z.literal("board") }),
  z.object({ screen: z.literal("study"), courseId: courseIdSchema }),
]);

export const agentActionSchema = z.object({
  verb: z.enum(["created", "changed", "saved", "resolved", "discarded"]),
  target: z.enum(["course", "lesson", "session", "profile", "plan", "saved"]),
  label: z.string().min(1),
  detail: z.string().optional(),
  link: appLinkSchema.optional(),
});

export const stepKindSchema = z.enum(["read", "search", "write", "web", "other"]);

export const activityStepSchema = z.object({
  kind: stepKindSchema,
  label: z.string().min(1),
  detail: z.string().optional(),
  ok: z.boolean(),
  ms: z.number().int().nonnegative(),
});

export const turnActivitySchema = z.object({
  ms: z.number().int().nonnegative(),
  steps: z.array(activityStepSchema),
});

export const conversationEntrySchema = z.object({
  at: isoDateTimeSchema,
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  actions: z.array(agentActionSchema).optional(),
  error: z.object({ kind: tutorErrorKindSchema, message: z.string() }).optional(),
  activity: turnActivitySchema.optional(),
  /**
   * Motor que gerou a resposta (ADR 0027), por exemplo "claude" ou "codex". Opcional e, por enquanto, nenhum
   * gravador preenche: entradas antigas e atuais ficam sem o campo e continuam válidas. Texto livre para um motor
   * novo não invalidar arquivos já gravados.
   */
  engine: z.string().trim().min(1).max(40).optional(),
});

// Usa o campo de erro que já existe nos arquivos de conversa.
export const interruptedReply = { kind: "unknown", message: "Resposta interrompida." } as const satisfies z.infer<typeof conversationEntrySchema>["error"];

/** A mesma marca de resposta interrompida no idioma pedido; o tipo do erro não muda. */
export function interruptedReplyFor(language: Language = "pt") {
  return { kind: "unknown" as const, message: coreText(language).session.interruptedReply } satisfies z.infer<typeof conversationEntrySchema>["error"];
}

/** Reconhece a resposta interrompida gravada em qualquer um dos idiomas. */
export function isInterruptedReply(error: { kind: string; message: string } | undefined): boolean {
  return error?.kind === "unknown" && Object.values(coreMessages).some((messages) => messages.session.interruptedReply === error.message);
}
