import type { OverviewCourse } from "@tino/core";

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
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { unit: "hours", count: hours };
  const days = Math.floor(hours / 24);
  if (days < 2) return { unit: "yesterday" };
  if (days < 7) return { unit: "days", count: days };
  if (days < 30) return { unit: "weeks", count: Math.floor(days / 7) };
  return { unit: "months", count: Math.max(1, Math.floor(days / 30)) };
}

/**
 * Forma curta, para a barra lateral. O "há" diz que é o tempo desde o último estudo (card 240): sozinho, "4 d"
 * podia ser prazo ou sequência. As unidades seguem abreviadas para não cortar o nome do curso.
 */
export function relativeTime(iso: string, now: Date): string {
  const time = elapsed(iso, now);
  switch (time.unit) {
    case "now":
      return "agora";
    case "yesterday":
      return "ontem";
    case "minutes":
      return `há ${time.count} min`;
    case "hours":
      return `há ${time.count} h`;
    case "days":
      return `há ${time.count} d`;
    case "weeks":
      return `há ${time.count} sem`;
    case "months":
      return time.count < 2 ? "há 1 mês" : `há ${time.count} meses`;
  }
}

const spokenUnits = {
  minutes: ["minuto", "minutos"],
  hours: ["hora", "horas"],
  days: ["dia", "dias"],
  weeks: ["semana", "semanas"],
  months: ["mês", "meses"],
} as const;

/** Forma por extenso, para o leitor de tela ("há 3 dias" em vez de "3 d"). */
export function spokenRelativeTime(iso: string, now: Date): string {
  const time = elapsed(iso, now);
  if (time.unit === "now") return "agora";
  if (time.unit === "yesterday") return "ontem";
  const [one, many] = spokenUnits[time.unit];
  return `há ${time.count} ${time.count === 1 ? one : many}`;
}

/** "1 pendente", "2 pendentes". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
