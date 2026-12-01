import type { OverviewCourse } from "@tino/core";

function byRecent(courses: OverviewCourse[]): OverviewCourse[] {
  const dated = courses.filter((course) => course.lastActivityAt !== null);
  const undated = courses.filter((course) => course.lastActivityAt === null);
  dated.sort((a, b) => Date.parse(b.lastActivityAt ?? "") - Date.parse(a.lastActivityAt ?? ""));
  return [...dated, ...undated];
}

/** Ativos por atividade recente (sem atividade no fim, na ordem original); o estudo aberto sempre aparece. */
export function arrangeStudies(courses: OverviewCourse[], currentId: string | null, limit = 6) {
  const active = byRecent(courses.filter((course) => !course.archived));
  const visible = active.slice(0, limit);
  const hidden = active.slice(limit);
  const current = hidden.find((course) => course.id === currentId);
  if (current) {
    visible.push(current);
    hidden.splice(hidden.indexOf(current), 1);
  }
  return { visible, hidden, archived: byRecent(courses.filter((course) => course.archived)) };
}

export function relativeTime(iso: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 2) return "ontem";
  if (days < 7) return `${days} d`;
  if (days < 30) return `${Math.floor(days / 7)} sem`;
  const months = Math.floor(days / 30);
  return months < 2 ? "1 mês" : `${months} meses`;
}
