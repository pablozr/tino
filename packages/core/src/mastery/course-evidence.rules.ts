import { exerciseAssessment } from "../assessment/assessment.rules.ts";
import { summarizeCourse } from "../course/course.rules.ts";
import type { Course } from "../course/course.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import { currentProgress } from "../lesson/step-answers.schema.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { openMistakes } from "../mistake/open-mistakes.rules.ts";
import { nextLesson, openCards, reviewCards } from "../session/next-step.rules.ts";
import { toLocalDate } from "../shared/date.rules.ts";
import { resolveTrailUnits } from "../trail/trail.rules.ts";
import type { CourseEvidence, CourseEvidenceInput, WeakBase } from "./evidence.types.ts";
import { lessonEvidence } from "./lesson-evidence.rules.ts";

/**
 * Aulas donas dos conceitos que cada aula exige, sem ela mesma. A aula escrita pode ter trocado os conceitos do plano: o que
 * nenhuma outra assumiu continua da aula planejada para ele. Conceito que o plano também não declara é ignorado.
 */
function directRequires(course: Course, lessons: ReadonlyMap<string, Lesson>): Map<string, Set<string>> {
  const units = resolveTrailUnits(course, lessons);
  const planned = course.outline.flatMap((item) => (item.concepts ?? []).map((concept) => [concept.id, item.id] as const));
  const owner = new Map([...planned, ...units.flatMap((unit) => unit.nodes.map((node) => [node.id, unit.item.id] as const))]);
  return new Map(
    units.map((unit) => {
      // Sem conceito próprio (a aula escrita só repete os de outra), vale o que o plano exigia dela.
      const source = unit.nodes.some((node) => node.lessonOnly) ? (unit.item.concepts ?? []) : unit.nodes;
      const owners = source.flatMap(({ requires = [] }) => requires.flatMap((concept) => owner.get(concept) ?? []));
      return [unit.item.id, new Set(owners.filter((id) => id !== unit.item.id))] as const;
    }),
  );
}

/** Tudo de que a aula depende, direta ou indiretamente, sem ela mesma; um ciclo não prende a busca. */
function allRequires(direct: ReadonlyMap<string, ReadonlySet<string>>, lessonId: string): Set<string> {
  const found = new Set<string>();
  const queue = [lessonId];
  for (const id of queue) {
    for (const required of direct.get(id) ?? []) {
      if (required === lessonId || found.has(required)) continue;
      found.add(required);
      queue.push(required);
    }
  }
  return found;
}

type WeakInput = Pick<CourseEvidenceInput, "course" | "lessons" | "assessments" | "now">;

/**
 * O que fazer hoje por uma aula fraca; `null` se nada. Com cartões na revisão de hoje, é a revisão. Sem eles, um erro pede
 * reler a aula, menos quando ela já foi revista hoje, nesse erro ou depois dele: os cartões voltam outro dia, e mandar rever
 * de novo prenderia o aluno. Revisão de antes do erro não o cobriu.
 */
function weakness(
  { course, lessons, assessments, now }: WeakInput,
  { lessonId, state, written, answers }: CourseEvidence["lessons"][number],
  inReview: boolean,
  hasOpenCard: boolean,
): Pick<WeakBase, "reason" | "action" | "wrongAt" | "mistake"> | null {
  if (state !== "wrong_last" && state !== "review_due") return null;
  if (inReview) return { reason: state, action: "review", wrongAt: null, mistake: null };
  if (state !== "wrong_last" || !written) return null;
  const today = toLocalDate(now);
  const wrongAt = answers.findLast((answer) => answer.result === "wrong")?.at ?? null;
  const sinceWrong = answers.filter((answer) => wrongAt === null || Date.parse(answer.at) >= Date.parse(wrongAt));
  if (sinceWrong.some((answer) => answer.source === "card" && toLocalDate(new Date(answer.at)) === today)) return null;
  const mistakes = openMistakes({ courseId: course.id, lessons: [...lessons.values()], assessments, now });
  return {
    reason: state,
    action: "read",
    wrongAt,
    // Um cartão antecipado dela ainda pode ser respondido hoje: o nome do erro entregaria a resposta.
    mistake: hasOpenCard ? null : (mistakes.find((mistake) => mistake.lessonId === lessonId)?.label ?? null),
  };
}

/**
 * A prova de cada aula do plano e a base fraca da próxima, entre as aulas de que ela depende. A que está na revisão de hoje
 * vem antes, como no próximo passo; depois erro antes de vencido, a que sustenta mais aulas e, no empate, a primeira do plano.
 */
export function courseEvidence({ course, lessons, assessments, reviewState, fragile, session, progress, stepAnswers, now }: CourseEvidenceInput): CourseEvidence {
  const direct = directRequires(course, lessons);
  const required = new Map([...direct.keys()].map((id) => [id, allRequires(direct, id)]));
  const evidence = course.outline.map(({ id, title }) => ({
    lessonId: id,
    title: lessons.get(id)?.title ?? title,
    written: lessons.has(id),
    requires: [...(direct.get(id) ?? [])],
    dependents: [...required.values()].filter((ids) => ids.has(id)).length,
    ...lessonEvidence({ ref: { courseId: course.id, lessonId: id }, lesson: lessons.get(id) ?? null, assessments, reviewState, now }),
  }));

  const next = nextLesson(summarizeCourse(course, [...lessons.values()]), progress, assessments);
  // A próxima com o exercício enviado só falta concluir: nenhuma base passa na frente dela.
  const started = next !== null && exerciseAssessment(assessments, { courseId: course.id, lessonId: next.lessonId }) !== undefined;
  const bases = next === null || started ? undefined : required.get(next.lessonId);
  // Com um passo da próxima já respondido, o aluno seguiu sem reler: o pedido não volta. A revisão do dia continua.
  const nextSteps = (next && lessons.get(next.lessonId)?.steps) ?? [];
  const moved = next !== null && Object.keys(currentProgress(nextSteps, stepAnswers.lessons[lessonRefKey({ courseId: course.id, lessonId: next.lessonId })] ?? {})).length > 0;
  const inReview = new Set(reviewCards({ now, session, reviewState, fragile }).map(({ ref }) => lessonRefKey(ref)));
  const open = new Set(openCards({ now, session, reviewState, fragile }).map(({ ref }) => lessonRefKey(ref)));
  const weak = evidence
    .flatMap((lesson) => {
      if (!bases?.has(lesson.lessonId)) return [];
      const key = lessonRefKey({ courseId: course.id, lessonId: lesson.lessonId });
      const found = weakness({ course, lessons, assessments, now }, lesson, inReview.has(key), open.has(key));
      return found === null || (moved && found.action === "read") ? [] : [{ lessonId: lesson.lessonId, title: lesson.title, ...found, dependents: lesson.dependents }];
    })
    .sort(
      (a, b) =>
        Number(b.action === "review") - Number(a.action === "review") || Number(b.reason === "wrong_last") - Number(a.reason === "wrong_last") || b.dependents - a.dependents,
    );

  return {
    courseId: course.id,
    nextLesson: next === null ? null : { ...next, written: lessons.has(next.lessonId) },
    weakBase: weak[0] ?? null,
    otherBases: weak.slice(1).filter((base) => base.action === "read"),
    lessons: evidence,
  };
}
