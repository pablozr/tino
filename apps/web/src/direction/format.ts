import type { Language } from "@tino/core";
import { locales } from "../language/language.ts";

/** "10 de dez. de 2026"; o meio-dia evita que o fuso mude o dia. */
export function fullDate(isoDate: string, language: Language): string {
  return new Intl.DateTimeFormat(locales[language], { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${isoDate}T12:00`));
}

/** Minutos de "90", "90 min", "4 horas", "1,5 h" ou "1h30"; `null` no que dá margem a dúvida. Número sozinho são minutos. */
export function parseMinutes(text: string): number | null {
  const time = text.trim().toLowerCase();
  const minutes = /^(\d+)\s*(?:m|min|mins|minutos?|minutes?)?$/.exec(time);
  if (minutes) return Number(minutes[1]);
  const hours = /^(\d+(?:[.,]\d+)?)\s*(?:h|hr|hrs|horas?|hours?)$/.exec(time);
  if (hours) return Math.round(Number(hours[1]!.replace(",", ".")) * 60);
  const both = /^(\d+)\s*(?:h|hr|hrs|horas?|hours?)\s*(?:e|and)?\s*([0-5]?\d)\s*(?:m|min|mins|minutos?|minutes?)?$/.exec(time);
  return both ? Number(both[1]) * 60 + Number(both[2]) : null;
}

/** "4 h", "1 h 30 min" ou "45 min". */
export function hoursAndMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [hours ? `${hours} h` : "", minutes ? `${minutes} min` : ""].filter(Boolean).join(" ");
}

/** Nome por extenso; 0 é domingo. */
export function weekdayName(weekday: number, language: Language): string {
  return new Intl.DateTimeFormat(locales[language], { weekday: "long" }).format(new Date(2026, 0, 4 + weekday));
}
