import type { LanguageValue as Language } from "../api/language.schema.ts";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import { coreText } from "../messages.ts";
import { cardRetention, parseReviewCardKey } from "../review/review.rules.ts";
import type { ReviewState } from "../review/review.types.ts";
import type { ConceptStat } from "./profile.types.ts";

const START = "<!-- tino:avaliacoes:inicio -->";
const END = "<!-- tino:avaliacoes:fim -->";

const FIRM_MIN_MASTERY = 80;
const FIRM_MIN_COUNT = 2;
const FRAGILE_MAX_MASTERY = 60;
// Retenção que o FSRS mira no vencimento do cartão: acima dela o domínio não passa da média.
const TARGET_RETENTION = 0.9;

/** Nível de domínio de um conceito: firme com nota alta e avaliações suficientes, frágil com nota baixa. */
export function conceptLevel(stat: ConceptStat): "firme" | "fragil" | "andamento" {
  if (stat.mastery >= FIRM_MIN_MASTERY && stat.count >= FIRM_MIN_COUNT) return "firme";
  if (stat.mastery < FRAGILE_MAX_MASTERY) return "fragil";
  return "andamento";
}

/**
 * Média das notas corrigidas por conceito, descontada do esquecimento dos cartões das aulas do conceito.
 * A nota de uma avaliação conta igual para todos os conceitos da aula; aula sem `concepts` entra pelo título.
 * Avaliação de aula que não está em `lessons` fica de fora, e cartão sem avaliação no conceito não cria conceito.
 */
export function conceptStats(
  assessments: Assessment[],
  lessons: ReadonlyMap<string, Pick<Lesson, "title" | "concepts">>,
  reviewState: ReviewState,
  now: Date,
): ConceptStat[] {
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

  const retentions = new Map<string, { total: number; count: number }>();
  for (const [key, card] of Object.entries(reviewState.cards)) {
    const lesson = lessons.get(lessonRefKey(parseReviewCardKey(key)));
    const retention = cardRetention(card.fsrs, now);
    if (lesson === undefined || retention === null) continue;
    for (const concept of lesson.concepts ?? [lesson.title]) {
      const sum = retentions.get(concept) ?? { total: 0, count: 0 };
      retentions.set(concept, { total: sum.total + retention, count: sum.count + 1 });
    }
  }

  return [...sums].map(([concept, { total, count }]) => {
    const average = Math.round(total / count);
    const seen = retentions.get(concept);
    const retention = seen === undefined ? null : seen.total / seen.count;
    const mastery = retention === null ? average : Math.round(average * Math.min(1, retention / TARGET_RETENTION));
    return { concept, average, count, retention, mastery };
  });
}

function lines(stats: ConceptStat[], language: Language): string {
  return stats.map((s) => coreText(language).assessments.line(s.concept, s.mastery, s.average, s.count)).join("\n");
}

/** Bloco entre marcadores com os conceitos firmes e frágeis; vazio quando não há nenhum dos dois. */
export function renderAssessmentsSection(stats: ConceptStat[], language: Language = "pt"): string {
  const t = coreText(language);
  const byName = (a: ConceptStat, b: ConceptStat) => a.concept.localeCompare(b.concept);
  const firm = stats.filter((s) => conceptLevel(s) === "firme").sort((a, b) => b.mastery - a.mastery || byName(a, b));
  const fragile = stats.filter((s) => conceptLevel(s) === "fragil").sort((a, b) => a.mastery - b.mastery || byName(a, b));
  if (firm.length === 0 && fragile.length === 0) return "";
  const parts = [t.assessments.heading, t.assessments.note];
  if (firm.length > 0) parts.push(`### ${t.assessments.firm}\n${lines(firm, language)}`);
  if (fragile.length > 0) parts.push(`### ${t.assessments.fragile}\n${lines(fragile, language)}`);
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
