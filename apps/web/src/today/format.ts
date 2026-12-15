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

export function sessionTitle(totalMinutes: number, language: Language): string {
  return todayMessages[language].sessionTitle(totalMinutes);
}

// Dia sem aula nova: diz isso com todas as letras e quanto a revisão pede.
export function reviewOnlySummary(cards: number, minutes: number, language: Language): string {
  return todayMessages[language].reviewOnly(cards, minutes);
}

// "AAAA-MM-DD" no fuso local, igual ao servidor (ambos rodam na mesma máquina).
function localDate(date: Date): string {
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

// Sem nada pendente, o texto depende de o aluno já ter um curso: "nenhuma aula escrita" só vale sem curso.
export function emptyMessage(needsInterview: boolean, hasCourse: boolean, language: Language): string {
  const text = todayMessages[language];
  if (needsInterview) return text.emptyInterview;
  return hasCourse ? text.emptyWithCourse : text.emptyWithoutCourse;
}
