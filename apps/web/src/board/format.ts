import type { BoardCard } from "@tino/core";

// "30 nov": o dia e o mês abreviado, sem "de" nem ponto.
function shortDate(iso: string): string {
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
