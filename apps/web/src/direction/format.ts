import type { Language } from "@tino/core";
import { locales } from "../language/language.ts";

/** "10 de dez. de 2026"; o meio-dia evita que o fuso mude o dia. */
export function fullDate(isoDate: string, language: Language): string {
  return new Intl.DateTimeFormat(locales[language], { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${isoDate}T12:00`));
}

/** Nome por extenso; 0 é domingo. */
export function weekdayName(weekday: number, language: Language): string {
  return new Intl.DateTimeFormat(locales[language], { weekday: "long" }).format(new Date(2026, 0, 4 + weekday));
}
