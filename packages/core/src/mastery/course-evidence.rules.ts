import { summarizeCourse } from "../course/course.rules.ts";
import type { Course } from "../course/course.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { nextLesson } from "../session/next-step.rules.ts";
import { resolveTrailUnits } from "../trail/trail.rules.ts";
import type { CourseEvidence, CourseEvidenceInput } from "./evidence.types.ts";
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

/**
 * A prova de cada aula do plano e a base fraca da próxima: entre as aulas de que ela depende, a que pede revisão. Erro vem
 * antes de vencido, depois a que sustenta mais aulas e, no empate, a primeira do plano.
 */
export function courseEvidence({ course, lessons, assessments, reviewState, progress, now }: CourseEvidenceInput): CourseEvidence {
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
  const bases = next === null ? undefined : required.get(next.lessonId);
  const weak = evidence
    .flatMap(({ lessonId, title, state, cards, dependents }) => {
      if (!bases?.has(lessonId)) return [];
      // Vencido e já respondido, à espera da correção, não deixa nada para o aluno fazer.
      if (state !== "wrong_last" && !(state === "review_due" && cards.due > 0)) return [];
      return [{ lessonId, title, reason: state, dependents }];
    })
    .sort((a, b) => Number(b.reason === "wrong_last") - Number(a.reason === "wrong_last") || b.dependents - a.dependents);

  return {
    courseId: course.id,
    nextLesson: next === null ? null : { ...next, written: lessons.has(next.lessonId) },
    weakBase: weak[0] ?? null,
    lessons: evidence,
  };
}
