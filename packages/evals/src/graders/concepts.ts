import { z } from "zod";
import { parseCourseMarkdown, parseLessonMarkdown } from "@tino/core";
import type { Course, EvalObservation, Lesson } from "@tino/core";
import { defineGrader } from "./define-grader.ts";

/** COURSE.md criados ou modificados na tentativa, relidos pelo parser do core. */
function writtenCourses(obs: EvalObservation): { path: string; course: Course | null; error: string | null }[] {
  const courses = [];
  for (const path of [...obs.changes.created, ...obs.changes.modified]) {
    const match = /^cursos\/([^/]+)\/COURSE\.md$/.exec(path);
    if (!match) continue;
    const parsed = parseCourseMarkdown(match[1] ?? "", obs.filesAfter[path]?.content ?? "");
    courses.push({ path, course: parsed.ok ? parsed.value : null, error: parsed.ok ? null : parsed.error.message });
  }
  return courses;
}

const NO_COURSES = { pass: false, detail: "nenhum COURSE.md criado ou modificado" };

export const conceptGraders = [
  defineGrader({
    name: "outline-concepts-valid",
    params: { maxPerItem: z.number().int().min(1).max(8).default(5) },
    check: (obs, { maxPerItem }) => {
      const courses = writtenCourses(obs);
      if (courses.length === 0) return NO_COURSES;
      const problems: string[] = [];
      for (const { path, course, error } of courses) {
        if (!course) {
          problems.push(`${path}: ${error}`);
          continue;
        }
        for (const item of course.outline) {
          const count = item.concepts?.length ?? 0;
          if (count < 1 || count > maxPerItem) problems.push(`${path}: ${item.id} tem ${count} conceitos, esperado de 1 a ${maxPerItem}`);
        }
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || "todos os itens do plano têm conceitos válidos" };
    },
  }),
  defineGrader({
    name: "concept-graph-branches",
    params: {},
    check: (obs) => {
      const courses = writtenCourses(obs);
      if (courses.length === 0) return NO_COURSES;
      const problems: string[] = [];
      for (const { path, course } of courses) {
        if (!course) {
          problems.push(`${path}: curso ilegível`);
          continue;
        }
        if (course.outline.length < 5) {
          problems.push(`${path}: só ${course.outline.length} itens, o mapa precisa de 5 ou mais para bifurcar`);
          continue;
        }
        const concepts = course.outline.flatMap((item) => item.concepts ?? []);
        const dependents = new Map<string, number>();
        for (const concept of concepts) for (const id of concept.requires ?? []) dependents.set(id, (dependents.get(id) ?? 0) + 1);
        const forks = [...dependents.values()].some((count) => count >= 2);
        const joins = concepts.some((concept) => (concept.requires?.length ?? 0) >= 2);
        if (!forks && !joins) problems.push(`${path}: o grafo é uma linha, nenhum conceito é requerido por 2 ou tem 2 requisitos`);
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || "o grafo bifurca ou junta caminhos" };
    },
  }),
  defineGrader({
    name: "map-keeps-lesson-concepts",
    params: {},
    check: (obs) => {
      const courses = writtenCourses(obs);
      if (courses.length === 0) return NO_COURSES;
      const problems: string[] = [];
      for (const { path, course } of courses) {
        if (!course) {
          problems.push(`${path}: curso ilegível`);
          continue;
        }
        const declared = new Set(course.outline.flatMap((item) => (item.concepts ?? []).map((concept) => concept.id)));
        for (const item of course.outline) {
          const lessonPath = path.replace(/COURSE\.md$/, `${item.id}.md`);
          const parsed = parseLessonMarkdown(item.id, obs.filesAfter[lessonPath]?.content ?? "");
          if (!parsed.ok) continue;
          const lesson: Lesson = parsed.value;
          for (const id of lesson.concepts ?? []) if (!declared.has(id)) problems.push(`${lessonPath}: o conceito ${id} da aula não aparece no plano`);
        }
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || "todo conceito das aulas escritas está no plano" };
    },
  }),
  defineGrader({
    name: "map-keeps-outline",
    params: {},
    check: (obs, _params, kase) => {
      const originalPath = Object.keys(kase.files).find((path) => /^cursos\/[^/]+\/COURSE\.md$/.test(path));
      if (originalPath === undefined) return { pass: false, detail: "o caso não traz o COURSE.md original em files" };
      const original = parseCourseMarkdown(originalPath.split("/")[1] ?? "", kase.files[originalPath] ?? "");
      if (!original.ok) return { pass: false, detail: `${originalPath} do caso é ilegível: ${original.error.message}` };
      const written = writtenCourses(obs).find((entry) => entry.path === originalPath);
      if (!written?.course) return { pass: false, detail: written ? `${originalPath}: ${written.error}` : `${originalPath} não foi gravado` };
      const after = written.course.outline;
      const before = original.value.outline;
      const problems: string[] = [];
      if (after.length !== before.length || after.some((item, i) => item.id !== before[i]?.id)) problems.push("os ids do plano mudaram de lugar ou de quantidade");
      for (const [i, item] of before.entries()) {
        const kept = after[i];
        if (!kept) continue;
        if (kept.title !== item.title) problems.push(`${item.id}: o título mudou`);
        if (item.concepts && JSON.stringify(kept.concepts) !== JSON.stringify(item.concepts)) problems.push(`${item.id}: os conceitos que já existiam mudaram`);
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || "ids, títulos e conceitos já existentes foram mantidos" };
    },
  }),
];
