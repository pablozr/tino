import type { Language, OverviewCourse } from "@tino/core";
import { dayMs, startOfDay } from "../board/format.ts";
import { layoutMessages } from "./messages.ts";

const activityTime = (course: OverviewCourse) => (course.lastActivityAt === null ? -Infinity : Date.parse(course.lastActivityAt));

// sort estável: quem não tem atividade fica no fim, na ordem original
const byRecent = (courses: OverviewCourse[]) => courses.toSorted((a, b) => activityTime(b) - activityTime(a) || 0);

/** Ativos por atividade recente (sem atividade no fim, na ordem original); o estudo aberto sempre aparece. */
export function arrangeStudies(courses: OverviewCourse[], currentId: string | null, limit = 6) {
  const active = byRecent(courses.filter((course) => !course.archived));
  const current = active.slice(limit).find((course) => course.id === currentId);
  const visible = current ? [...active.slice(0, limit), current] : active.slice(0, limit);
  const hidden = active.slice(limit).filter((course) => course !== current);
  return { visible, hidden, archived: byRecent(courses.filter((course) => course.archived)) };
}

/** Para onde vai o foco quando `id` sai da lista `ids`: o seguinte, o anterior se era o último, ou nada se esvaziou. */
export function neighbourAfterRemoval(ids: readonly string[], id: string): string | null {
  const index = ids.indexOf(id);
  if (index < 0) return null;
  return ids[index + 1] ?? ids[index - 1] ?? null;
}

type Elapsed =
  | { unit: "now" }
  | { unit: "yesterday" }
  | { unit: "minutes" | "hours" | "days" | "weeks" | "months"; count: number };

function elapsed(iso: string, now: Date): Elapsed {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000));
  if (minutes < 1) return { unit: "now" };
  if (minutes < 60) return { unit: "minutes", count: minutes };
  // Da primeira hora em diante vale o dia do calendário: ontem às 23h é ontem, mesmo visto às 8h.
  const days = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / dayMs);
  if (days < 1) return { unit: "hours", count: Math.floor(minutes / 60) };
  if (days < 2) return { unit: "yesterday" };
  if (days < 7) return { unit: "days", count: days };
  if (days < 30) return { unit: "weeks", count: Math.floor(days / 7) };
  return { unit: "months", count: Math.max(1, Math.floor(days / 30)) };
}

/**
 * Forma curta, para a barra lateral. O "há" diz que é o tempo desde o último estudo (card 240): sozinho, "4 d"
 * podia ser prazo ou sequência.
 */
export function relativeTime(iso: string, now: Date, language: Language): string {
  const text = layoutMessages[language];
  const time = elapsed(iso, now);
  if (time.unit === "now" || time.unit === "yesterday") return text[time.unit];
  return text.ago[time.unit](time.count);
}

/** Forma por extenso, para o leitor de tela ("há 3 dias" em vez de "há 3 d"). */
export function spokenRelativeTime(iso: string, now: Date, language: Language): string {
  const text = layoutMessages[language];
  const time = elapsed(iso, now);
  if (time.unit === "now" || time.unit === "yesterday") return text[time.unit];
  return text.spokenAgo[time.unit](time.count);
}

/** "1 pendente", "2 pendentes". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
