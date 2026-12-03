import type { Assessment } from "../assessment/assessment.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import type { ConceptStat } from "./profile.types.ts";

const START = "<!-- tino:avaliacoes:inicio -->";
const END = "<!-- tino:avaliacoes:fim -->";

const FIRM_MIN_AVERAGE = 80;
const FIRM_MIN_COUNT = 2;
const FRAGILE_MAX_AVERAGE = 60;

/** Nível de domínio de um conceito: firme com nota alta e avaliações suficientes, frágil com nota baixa. */
export function conceptLevel(stat: ConceptStat): "firme" | "fragil" | "andamento" {
  if (stat.average >= FIRM_MIN_AVERAGE && stat.count >= FIRM_MIN_COUNT) return "firme";
  if (stat.average < FRAGILE_MAX_AVERAGE) return "fragil";
  return "andamento";
}

/**
 * Média das notas corrigidas por conceito. A nota de uma avaliação conta igual para todos os conceitos da aula;
 * aula sem `concepts` entra pelo título. Avaliação de aula que não está em `lessons` fica de fora.
 */
export function conceptStats(assessments: Assessment[], lessons: ReadonlyMap<string, Pick<Lesson, "title" | "concepts">>): ConceptStat[] {
  const sums = new Map<string, { total: number; count: number }>();
  for (const a of assessments) {
    if (a.status !== "corrigida" || a.score === null) continue;
    const lesson = lessons.get(lessonRefKey(a.item));
    if (lesson === undefined) continue;
    for (const concept of lesson.concepts ?? [lesson.title]) {
      const sum = sums.get(concept) ?? { total: 0, count: 0 };
      sums.set(concept, { total: sum.total + a.score, count: sum.count + 1 });
    }
  }
  return [...sums].map(([concept, { total, count }]) => ({ concept, average: Math.round(total / count), count }));
}

function lines(stats: ConceptStat[]): string {
  return stats.map((s) => `- ${s.concept} — média ${s.average} (${s.count} ${s.count === 1 ? "avaliação" : "avaliações"})`).join("\n");
}

/** Bloco entre marcadores com os conceitos firmes e frágeis; vazio quando não há nenhum dos dois. */
export function renderAssessmentsSection(stats: ConceptStat[]): string {
  const byName = (a: ConceptStat, b: ConceptStat) => a.concept.localeCompare(b.concept);
  const firm = stats.filter((s) => conceptLevel(s) === "firme").sort((a, b) => b.average - a.average || byName(a, b));
  const fragile = stats.filter((s) => conceptLevel(s) === "fragil").sort((a, b) => a.average - b.average || byName(a, b));
  if (firm.length === 0 && fragile.length === 0) return "";
  const parts = ["## Avaliações", "Gerada pelo Tino a partir das notas das avaliações; não edite esta seção."];
  if (firm.length > 0) parts.push(`### Firmes\n${lines(firm)}`);
  if (fragile.length > 0) parts.push(`### Frágeis\n${lines(fragile)}`);
  return `${START}\n${parts.join("\n\n")}\n${END}`;
}

function locate(body: string): { before: string; block: string; after: string } | null {
  const start = body.indexOf(START);
  const end = start === -1 ? -1 : body.indexOf(END, start + START.length);
  if (end === -1) return null;
  const stop = end + END.length;
  return { before: body.slice(0, start).trim(), block: body.slice(start, stop), after: body.slice(stop).trim() };
}

/** A seção atual do corpo, com marcadores; vazio quando não existe. */
export function assessmentsSectionOf(body: string): string {
  return locate(body)?.block ?? "";
}

/** Tira a seção do corpo, se houver. */
export function stripAssessmentsSection(body: string): string {
  return replaceAssessmentsSection(body, "");
}

/** Troca a seção no lugar dela, ou anexa no fim; `section` vazio remove. Idempotente. */
export function replaceAssessmentsSection(body: string, section: string): string {
  const found = locate(body);
  const parts = found === null ? [body.trim(), section] : [found.before, section, found.after];
  return parts.filter((part) => part !== "").join("\n\n");
}
