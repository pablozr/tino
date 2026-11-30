import type { TutorContext } from "@tino/core";

/** Parte dinâmica da mensagem do aluno: aula em foco e, na abertura da conversa, o que foi dito antes. */
export function renderTutorContext(context: TutorContext, opts: { withRecent: boolean }): string {
  const lines: string[] = [];
  if (context.lesson) {
    const { ref, title, objective } = context.lesson;
    lines.push(`Aula em foco: "${title}" (${ref.courseId}/${ref.lessonId}). Objetivo: ${objective}`);
  }
  if (opts.withRecent && context.recent.length > 0) {
    lines.push("Conversa recente:", ...context.recent.map((e) => `- ${e.role === "user" ? "aluno" : "tutor"}: ${e.text}`));
  }
  return lines.join("\n");
}
