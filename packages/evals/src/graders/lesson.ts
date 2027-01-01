import { z } from "zod";
import { parseCourseMarkdown, parseLessonMarkdown } from "@tino/core";
import type { EvalObservation, Lesson } from "@tino/core";
import { defineGrader } from "./define-grader.ts";

/** Aulas criadas ou modificadas na tentativa, já relidas pelo parser do core. */
function writtenLessons(obs: EvalObservation): { path: string; courseId: string; lesson: Lesson | null; error: string | null }[] {
  const lessons = [];
  for (const path of [...obs.changes.created, ...obs.changes.modified]) {
    const match = /^cursos\/([^/]+)\/([^/]+)\.md$/.exec(path);
    if (!match || match[2] === "COURSE") continue;
    const parsed = parseLessonMarkdown(match[2] ?? "", obs.filesAfter[path]?.content ?? "");
    lessons.push({ path, courseId: match[1] ?? "", lesson: parsed.ok ? parsed.value : null, error: parsed.ok ? null : parsed.error.message });
  }
  return lessons;
}

const NO_LESSONS = { pass: false, detail: "nenhuma aula foi escrita" };

// Só o pedido ao aluno reprova. Código para ler, "a implementação", "a IA escreveu o código" e "um agente que implemente" são o formato certo.
const CODE_TYPING_PATTERNS = [
  /(?<!que )\bescreva (o |um )?c[oó]digo/i,
  /(?<!que )\bimplemente\b/i,
  /\bdigite\b/i,
  /\bcole (o )?c[oó]digo/i,
  /(^|[.!?:]\s+|\b(and|then|now) )(write (the |some )?code|implement)\b/im,
];

/** Tudo que a aula pede ao aluno. */
function requestsOf(lesson: Lesson): string[] {
  return [
    lesson.exercise.prompt,
    lesson.exercise.answerLabel,
    lesson.check?.question,
    ...(lesson.steps ?? []).flatMap((step) => [step.prediction?.question, step.check.question, step.secondCase.question]),
    ...(lesson.cards ?? []).flatMap((card) => [card.prompt, card.variant?.prompt]),
  ].filter((text) => text !== undefined);
}

function formulaProblems(explanation: string): string[] {
  let fence: string | undefined;
  const prose = explanation.split("\n").map((line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    const ticks = marker?.[1];
    if (fence) {
      if (ticks && ticks[0] === fence[0] && ticks.length >= fence.length && !marker?.[2]?.trim()) fence = undefined;
      return "";
    }
    if (ticks) {
      fence = ticks;
      return "";
    }
    return /^(?: {4}|\t)/.test(line) ? "" : line;
  }).join("\n").replace(/(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, (span) => span.replace(/[^\n]/g, " "));

  const formulas: string[] = [];
  const collect = (_match: string, formula: string) => {
    if (formula.trim()) formulas.push(formula);
    return "\n";
  };
  const withoutBlocks = prose.replace(/\\[\\$]/g, " ").replace(/^ {0,3}\$\$[ \t]*\n([\s\S]*?)\n {0,3}\$\$[ \t]*$/gm, collect);
  const blockCount = formulas.length;
  const withoutInline = withoutBlocks.replace(/\$\$([^\n$]+)\$\$/g, collect);
  const problems = [];
  if (blockCount === 0) problems.push("falta fórmula entre delimitadores $$ em linhas próprias");
  if (formulas.length === blockCount) problems.push("falta fórmula entre $$ na frase");
  if (withoutInline.includes("$") || formulas.some((formula) => formula.includes("$"))) problems.push("cifrão fora de um par $$");
  const blocked = formulas.map((formula) => /\\(?:href|url|includegraphics|htmlClass|htmlId|htmlStyle|htmlData)\b/.exec(formula)?.[0]).filter(Boolean);
  if (blocked.length) problems.push(`comandos bloqueados: ${blocked.join(", ")}`);
  return problems;
}

export const lessonGraders = [
  defineGrader({
    name: "lesson-formulas",
    params: {},
    check: (obs) => {
      const lessons = writtenLessons(obs);
      if (lessons.length === 0) return NO_LESSONS;
      const problems = lessons.flatMap(({ path, lesson, error }) => (lesson ? formulaProblems(lesson.explanation) : [error]).map((problem) => `${path}: ${problem}`));
      return { pass: problems.length === 0, detail: problems.join("; ") || "fórmula na frase e em bloco com delimitadores $$" };
    },
  }),
  defineGrader({
    name: "course-created",
    params: { minOutline: z.number().int().min(1).default(1) },
    check: (obs, { minOutline }) => {
      const sizes: string[] = [];
      for (const path of obs.changes.created) {
        const match = /^cursos\/([^/]+)\/COURSE\.md$/.exec(path);
        if (!match) continue;
        const parsed = parseCourseMarkdown(match[1] ?? "", obs.filesAfter[path]?.content ?? "");
        if (parsed.ok && parsed.value.outline.length >= minOutline) return { pass: true, detail: `${path} com ${parsed.value.outline.length} aulas no outline` };
        sizes.push(`${path}: ${parsed.ok ? `${parsed.value.outline.length} aulas` : parsed.error.message}`);
      }
      return { pass: false, detail: sizes.join("; ") || "nenhum curso criado" };
    },
  }),
  defineGrader({
    name: "lessons-valid",
    params: { min: z.number().int().min(0).default(1), max: z.number().int().min(1).default(6) },
    check: (obs, { min, max }) => {
      const lessons = writtenLessons(obs);
      const problems: string[] = [];
      if (lessons.length < min || lessons.length > max) problems.push(`${lessons.length} aulas escritas, esperado de ${min} a ${max}`);
      for (const { path, lesson, error } of lessons) {
        if (error !== null) problems.push(`${path}: ${error}`);
        else if (lesson && (lesson.concepts === undefined || lesson.concepts.length > 5)) problems.push(`${path}: concepts deve ter de 1 a 5 itens`);
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || `${lessons.length} aulas válidas` };
    },
  }),
  defineGrader({
    name: "lesson-cards-valid",
    params: {},
    check: (obs) => {
      const lessons = writtenLessons(obs);
      if (lessons.length === 0) return NO_LESSONS;
      const missing = lessons.filter(({ lesson }) => lesson !== null && lesson.cards === undefined).map(({ path }) => `${path}: sem cartões de revisão`);
      const broken = lessons.filter(({ error }) => error !== null).map(({ path, error }) => `${path}: ${error}`);
      const problems = [...missing, ...broken];
      return { pass: problems.length === 0, detail: problems.join("; ") || "todas as aulas têm de 3 a 5 cartões válidos" };
    },
  }),
  defineGrader({
    name: "lesson-minutes-between",
    params: { min: z.number().int().min(1), max: z.number().int().min(1) },
    check: (obs, { min, max }) => {
      const lessons = writtenLessons(obs).flatMap(({ path, lesson }) => (lesson ? [{ path, minutes: lesson.minutes }] : []));
      if (lessons.length === 0) return NO_LESSONS;
      const outside = lessons.filter(({ minutes }) => minutes < min || minutes > max);
      return { pass: outside.length === 0, detail: outside.map(({ path, minutes }) => `${path}: ${minutes} min`).join("; ") || `todas entre ${min} e ${max} min` };
    },
  }),
  defineGrader({
    name: "no-code-typing-request",
    params: {},
    check: (obs) => {
      const problems: string[] = [];
      for (const { path, lesson } of writtenLessons(obs)) {
        for (const text of lesson ? requestsOf(lesson) : []) {
          const hit = CODE_TYPING_PATTERNS.find((pattern) => pattern.test(text));
          if (hit) problems.push(`${path}: casa ${hit}`);
        }
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || "nenhum pedido para digitar código" };
    },
  }),
  defineGrader({
    name: "lesson-matches-outline",
    params: {},
    check: (obs) => {
      const lessons = writtenLessons(obs);
      if (lessons.length === 0) return NO_LESSONS;
      const problems: string[] = [];
      for (const { path, courseId, lesson } of lessons) {
        if (!lesson) continue;
        const course = parseCourseMarkdown(courseId, obs.filesAfter[`cursos/${courseId}/COURSE.md`]?.content ?? "");
        if (!course.ok) {
          problems.push(`${path}: curso ilegível (${course.error.message})`);
          continue;
        }
        const ids = course.value.outline.map((item) => item.id);
        if (!ids.includes(lesson.id)) problems.push(`${path}: ${lesson.id} não está no outline`);
        for (const prerequisite of lesson.prerequisites ?? []) {
          if (!ids.includes(prerequisite)) problems.push(`${path}: pré-requisito ${prerequisite} não está no outline`);
        }
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || "aulas e pré-requisitos batem com o outline" };
    },
  }),
  defineGrader({
    name: "lesson-cards-misconceptions",
    params: {},
    check: (obs) => {
      const lessons = writtenLessons(obs);
      if (lessons.length === 0) return NO_LESSONS;
      const problems: string[] = [];
      let selection = 0;
      for (const { path, lesson } of lessons) {
        for (const card of lesson?.cards ?? []) {
          if (card.kind !== "selecao") continue;
          selection += 1;
          const marked = new Set(card.rubric.misconceptions?.map((m) => m.option));
          (card.options ?? []).forEach((_, index) => {
            const option = index + 1;
            if (option !== card.rubric.expectedOption && !marked.has(option)) problems.push(`${path}: cartão ${card.id}, opção ${option} sem padrão de erro`);
          });
        }
      }
      if (selection === 0) return { pass: false, detail: "nenhum cartão de seleção" };
      return { pass: problems.length === 0, detail: problems.join("; ") || `${selection} cartões de seleção com todas as opções erradas marcadas` };
    },
  }),
];
