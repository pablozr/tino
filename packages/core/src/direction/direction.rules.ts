import { slugify } from "../discovery/discovery.rules.ts";
import type { RoutineDay } from "../routine/routine.types.ts";
import { addDays } from "../shared/date.rules.ts";
import type { DirectionFile, DirectionOption, DirectionRecord, DirectionResearch, DirectionStrength } from "./direction.types.ts";

const LASTING_DAYS = 365;
const LOGIN_HOST = /^https:\/\/(?:[^/?#]+\.)?(?:x\.com|twitter\.com|t\.co|linkedin\.com|facebook\.com|instagram\.com|threads\.(?:net|com))(?:[/?#:]|$)/i;

/** Maior número de tipos de sinal que dá para cobrir usando cada origem uma vez só. */
function countSignals(direction: Pick<DirectionOption, "sources">, today: string): number {
  const origins = (["use", "demand", "lasting"] as const).map((signal) =>
    direction.sources
      .filter((source) => source.signal === signal && (signal !== "lasting" || (source.publishedAt !== null && source.publishedAt <= addDays(today, -LASTING_DAYS))))
      .map((source) => source.origin.trim().toLowerCase()),
  );
  const cover = (from: number, used: string[]): number => {
    const candidates = origins[from];
    if (!candidates) return 0;
    const taken = candidates.filter((origin) => !used.includes(origin)).map((origin) => 1 + cover(from + 1, [...used, origin]));
    return Math.max(cover(from + 1, used), ...taken);
  };
  return cover(0, []);
}

/** A força vem da contagem dos sinais, nunca de uma nota dada pelo modelo. */
export function directionStrength(direction: Pick<DirectionOption, "sources">, today: string): DirectionStrength {
  return (["watch", "weak_trial", "trial", "strong"] as const)[countSignals(direction, today)] ?? "watch";
}

/** O que o schema não alcança. As frases voltam ao modelo para ele corrigir. */
export function directionProblems(research: DirectionResearch, today: string): string[] {
  const problems: string[] = [];
  for (const source of [...research.directions.flatMap((direction) => direction.sources), ...research.changes]) {
    if (source.publishedAt !== null && source.publishedAt > today) problems.push(`- a fonte ${source.url} tem data no futuro (${source.publishedAt}); use a data da página ou null`);
  }
  for (const { url } of [...research.directions.flatMap((direction) => direction.sources), ...research.changes, ...research.ignore]) {
    if (LOGIN_HOST.test(url)) problems.push(`- a fonte ${url} exige login e não pode ser conferida; procure outra que confirme`);
  }
  for (const direction of research.directions) {
    if (direction.stance === "now" && countSignals(direction, today) === 0) problems.push(`- a direção ${direction.id} é "now", mas nenhuma fonte traz sinal de uso, procura ou permanência`);
  }
  return problems;
}

export function directionFileName(file: Pick<DirectionFile, "date" | "directions">): string {
  return `${file.date}-${slugify(file.directions.find((direction) => direction.stance === "now")?.title ?? "", "rumo")}`;
}

/** Sempre o mesmo para a mesma direção do mesmo rumo: retomar a criação encontra o curso. A hora separa dois rumos do mesmo dia. */
export function directionCourseId(file: Pick<DirectionFile, "researchedAt">, directionId: string): string {
  return `${directionId}-${file.researchedAt.replace(/\D/g, "")}`;
}

/** O rumo que vale é o da escolha mais recente; pesquisar de novo sem escolher não o troca. */
export function currentDirection<T extends Pick<DirectionRecord, "chosen">>(records: T[]): T | null {
  return records.reduce<T | null>((best, record) => (record.chosen && (!best?.chosen || Date.parse(record.chosen.at) >= Date.parse(best.chosen.at)) ? record : best), null);
}

const SPREAD = [[6], [2, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5]];

/** Divide o tempo de uma semana ruim em dias de cerca de meia hora, espalhados pela semana. */
export function suggestedRoutineDays(weeklyMinutes: number): RoutineDay[] {
  const weekdays = SPREAD[Math.min(SPREAD.length, Math.max(1, Math.floor(weeklyMinutes / 30))) - 1] ?? [];
  const minutes = Math.min(90, Math.max(10, Math.floor(weeklyMinutes / weekdays.length / 5) * 5));
  return weekdays.map((weekday) => ({ weekday, cue: null, time: null, minutes }));
}
