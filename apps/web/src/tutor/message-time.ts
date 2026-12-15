import type { Language } from "@tino/core";
import { dayMs, shortDate, startOfDay } from "../board/format.ts";
import { locales } from "../language/language.ts";
import { tutorMessages } from "./messages.ts";

/** "21:14", "ontem, 21:14" ou "28 nov, 21:14", no horário local. Em inglês, "9:14 PM" e "Nov 28, 9:14 PM". */
export function formatMessageTime(iso: string, now: Date, language: Language): string {
  const hour = language === "pt" ? "2-digit" : "numeric";
  const clock = new Intl.DateTimeFormat(locales[language], { hour, minute: "2-digit" }).format(new Date(iso));
  const days = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / dayMs);
  if (days === 0) return clock;
  if (days === 1) return tutorMessages[language].yesterdayAt(clock);
  return `${shortDate(iso, language)}, ${clock}`;
}
