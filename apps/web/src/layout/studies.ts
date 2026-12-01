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
