import type { BoardCard, Language } from "@tino/core";
import { locales } from "../language/language.ts";
import { boardMessages } from "./messages.ts";

// "30 nov", sem "de" nem ponto; em inglês, "Nov 30".
export function shortDate(iso: string, language: Language): string {
  const text = new Intl.DateTimeFormat(locales[language], { day: "numeric", month: "short" }).format(new Date(iso));
  return language === "pt" ? text.replace(" de ", " ").replace(".", "") : text;
}

export function cardHint(card: BoardCard, column: "saved" | "todo" | "week" | "done", language: Language): string | null {
  const text = boardMessages[language];
  if (card.kind === "planned") return text.notWritten;
  if (column === "done" && card.result) {
    return `${text.result(card.result.right, card.result.total)}${card.result.backToReview ? ` · ${text.backToReview}` : ""}`;
  }
  if (column === "done") return card.completedAt ? text.completedOn(shortDate(card.completedAt, language)) : text.completed;
  const minutes = card.minutes === null ? null : `${card.minutes} min`;
  if (column === "week") return minutes ? `${text.today} · ${minutes}` : text.today;
  return minutes ? `${text.ready} · ${minutes}` : text.ready;
}

export function idleLabel(idleDays: number | null, language: Language): string | null {
  return idleDays !== null && idleDays >= 3 ? boardMessages[language].idle(idleDays) : null;
}

export const dayMs = 86_400_000;

export function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function savedAge(savedAt: string, now: Date, language: Language): string {
  const text = boardMessages[language];
  const saved = new Date(savedAt);
  if (now.getTime() - saved.getTime() < 3_600_000) return text.savedNow;
  const days = Math.round((startOfDay(now) - startOfDay(saved)) / dayMs);
  if (days <= 0) return text.savedToday;
  if (days === 1) return text.savedYesterday;
  return text.savedDaysAgo(days);
}

// Na faixa "Sem assunto" o cartão diz de onde veio; nas faixas de curso o ícone já diz.
export function savedHint(card: BoardCard, now: Date, inInbox: boolean, language: Language): string {
  if (!card.saved) return "";
  const age = savedAge(card.saved.savedAt, now, language);
  if (!inInbox) return age;
  const source = card.saved.url ? new URL(card.saved.url).hostname.replace(/^www\./, "") : boardMessages[language].note;
  return `${source} · ${age}`;
}
