import { dayMs, shortDate, startOfDay } from "../board/format.ts";

const clockFormat = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** "21:14", "ontem, 21:14" ou "28 nov, 21:14", no horário local. */
export function formatMessageTime(iso: string, now: Date): string {
  const clock = clockFormat.format(new Date(iso));
  const days = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / dayMs);
  if (days === 0) return clock;
  if (days === 1) return `ontem, ${clock}`;
  return `${shortDate(iso)}, ${clock}`;
}
