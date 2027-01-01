import type { BoardCard, Language } from "@tino/core";
import { locales } from "../language/language.ts";
import { boardMessages } from "./messages.ts";

// "30 nov", sem "de" nem ponto; em inglês, "Nov 30".
export function shortDate(iso: string, language: Language): string {
  const text = new Intl.DateTimeFormat(locales[language], { day: "numeric", month: "short" }).format(new Date(iso));
  return language === "pt" ? text.replace(" de ", " ").replace(".", "") : text;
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

// Sem estudo, a linha diz de onde veio; com estudo, o ícone já diz.
export function savedHint(card: BoardCard, now: Date, inInbox: boolean, language: Language): string {
  if (!card.saved) return "";
  const age = savedAge(card.saved.savedAt, now, language);
  if (!inInbox) return age;
  const source = card.saved.url ? new URL(card.saved.url).hostname.replace(/^www\./, "") : boardMessages[language].note;
  return `${source} · ${age}`;
}
