import type { Language } from "@tino/core";
import { tutorMessages } from "../messages.ts";

/** "Pensou por 4 s · leu 2 arquivos · 1 ação", sem os zeros. */
export function activitySummary(activity: { ms: number; steps: { kind: string }[] }, language: Language): string {
  const t = tutorMessages[language].activity;
  const seconds = Math.round(activity.ms / 1000);
  const parts = [seconds < 1 ? t.thoughtBriefly : t.thoughtFor(seconds)];
  const reads = activity.steps.filter((step) => step.kind === "read").length;
  const actions = activity.steps.length - reads;
  if (reads > 0) parts.push(t.read(reads));
  if (actions > 0) parts.push(t.actions(actions));
  return parts.join(" · ");
}

/** "1,2 s" para a duração de um passo; em inglês, "1.2 s". */
export function stepDuration(ms: number, language: Language): string {
  const seconds = (ms / 1000).toFixed(1);
  return `${language === "pt" ? seconds.replace(".", ",") : seconds} s`;
}
