import type { Language } from "@tino/core";
import { locales } from "../language/language.ts";
import { todayMessages } from "./messages.ts";

// "Segunda, 30 de novembro": o dia da semana sem "-feira" e com inicial maiúscula. Em inglês, "Monday, November 30".
export function formatLongDate(date: Date, language: Language): string {
  const text = new Intl.DateTimeFormat(locales[language], { weekday: "long", day: "numeric", month: "long" })
    .format(date)
    .replace("-feira", "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatMinutes(minutes: number): string {
  return `${minutes} min`;
}

// "AAAA-MM-DD" no fuso local, igual ao servidor (ambos rodam na mesma máquina).
export function localDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

// Hoje, amanhã ou o dia por extenso ("quinta, 17 de dezembro"), com a quantidade de cartões que vencem até lá.
export function nextReviewText(next: { date: string; cards: number }, now: Date, language: Language): string {
  const text = todayMessages[language];
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const [y = 1970, m = 1, d = 1] = next.date.split("-").map(Number);
  const long = formatLongDate(new Date(y, m - 1, d), language);
  // O inglês mantém a maiúscula do dia da semana no meio da frase.
  const written = language === "pt" ? long.charAt(0).toLowerCase() + long.slice(1) : long;
  const day = next.date <= localDate(now) ? text.today : next.date === localDate(tomorrow) ? text.tomorrow : written;
  return text.nextReview(day, next.cards);
}

export function sessionCount(count: number, language: Language): string {
  return todayMessages[language].sessions(count);
}
