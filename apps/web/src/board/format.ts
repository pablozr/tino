import type { BoardCard } from "@tino/core";

// "30 nov": o dia e o mês abreviado, sem "de" nem ponto.
export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" })
    .format(new Date(iso))
    .replace(" de ", " ")
    .replace(".", "");
}

export function cardHint(card: BoardCard, column: "saved" | "todo" | "week" | "done"): string | null {
  if (card.kind === "planned") return "ainda não escrita";
  if (column === "done" && card.result) {
    return `acertou ${card.result.right} de ${card.result.total}${card.result.backToReview ? " · voltou para revisão" : ""}`;
  }
  if (column === "done") return card.completedAt ? `concluída ${shortDate(card.completedAt)}` : "concluída";
  const minutes = card.minutes === null ? null : `${card.minutes} min`;
  if (column === "week") return minutes ? `hoje · ${minutes}` : "hoje";
  return minutes;
}

export function idleLabel(idleDays: number | null): string | null {
  return idleDays !== null && idleDays >= 3 ? `parado há ${idleDays} dias` : null;
}

export const dayMs = 86_400_000;

export function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function savedAge(savedAt: string, now: Date): string {
  const saved = new Date(savedAt);
  if (now.getTime() - saved.getTime() < 3_600_000) return "guardado agora";
  const days = Math.round((startOfDay(now) - startOfDay(saved)) / dayMs);
  if (days <= 0) return "guardado hoje";
  if (days === 1) return "guardado ontem";
  return `guardado há ${days} dias`;
}

// Na faixa "Sem assunto" o cartão diz de onde veio; nas faixas de curso o ícone já diz.
export function savedHint(card: BoardCard, now: Date, inInbox: boolean): string {
  if (!card.saved) return "";
  const age = savedAge(card.saved.savedAt, now);
  if (!inInbox) return age;
  const source = card.saved.url ? new URL(card.saved.url).hostname.replace(/^www\./, "") : "nota";
  return `${source} · ${age}`;
}
