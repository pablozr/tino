import { z } from "zod";
import { languageSchema, parseCourseMarkdown, parseLessonMarkdown } from "@tino/core";
import type { Course, EvalObservation, Language, Lesson } from "@tino/core";
import { defineGrader } from "./define-grader.ts";

const PT_WORDS = new Set(`
nao voce uma um com para que por mas mais como seu sua seus suas isso isto este esta esse essa tambem ja sobre entre quando onde porque entao ha foi era tem pode deve fazer pelo pela pelos pelas sao estao muito pouco cada todo toda todos todas sem depois antes durante ainda apenas aqui ali qual quais quem agora hoje sempre nunca talvez mesmo mesma outro outra outros outras primeiro exemplo resposta aluno aula licao curso estudo estudar escreva leia responda julgue corrija avalie explique considere usando precisamos oi ola sim e o de da das dos na nas ao aos ou se ser ter tudo bem obrigado obrigada
`.trim().split(/\s+/));

const EN_WORDS = new Set(`
the is are was were be been being of to in on at for with and or that this these those it its you your we they their them not but from by can will would should could have has had does did doing what when where why how more than then so if about into over also just only after before between through each every some any all my our hello hi hey yes thanks thank please study course lesson answer question explain write read follow following using use because lets let an
`.trim().split(/\s+/));

const DIACRITICS = /[ãõçáéíóúâêôà]/i;

function plainText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_>#~]/g, " ");
}

/** Pontuação simples de idioma: palavras comuns e presença de acento português. Texto sem pista nenhuma conta como neutro. */
export function languageScores(text: string): { pt: number; en: number } {
  const clean = plainText(text);
  const words = clean.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().match(/[a-z]+/g) ?? [];
  let pt = DIACRITICS.test(clean) ? 1 : 0;
  let en = 0;
  for (const word of words) {
    if (PT_WORDS.has(word)) pt += 1;
    if (EN_WORDS.has(word)) en += 1;
  }
  return { pt, en };
}

export function matchesLanguage(text: string, expected: Language): boolean {
  const scores = languageScores(text);
  if (scores.pt === 0 && scores.en === 0) return true;
  return expected === "pt" ? scores.pt >= scores.en && scores.pt > 0 : scores.en >= scores.pt && scores.en > 0;
}

function languageCheck(text: string, expected: Language) {
  const scores = languageScores(text);
  return { pass: matchesLanguage(text, expected), detail: `pontos pt ${scores.pt}, en ${scores.en}; esperado ${expected}` };
}

function proseOfCourse(course: Course): string {
  return [
    course.title,
    course.goal,
    course.description,
    ...course.outline.flatMap((item) => [item.title, ...(item.concepts ?? []).map((concept) => concept.label)]),
  ].join("\n");
}

function proseOfLesson(lesson: Lesson): string {
  const texts: (string | undefined)[] = [
    lesson.title,
    lesson.summary,
    lesson.objective,
    lesson.explanation,
    lesson.example,
    lesson.exercise.prompt,
    lesson.exercise.context,
    lesson.exercise.answerLabel,
    ...(lesson.exercise.options ?? []),
    ...lesson.exercise.rubric.criteria,
    lesson.exercise.rubric.explanation,
    ...(lesson.exercise.rubric.misconceptions ?? []).map((item) => item.label),
    lesson.check?.question,
    lesson.check?.answer,
    ...(lesson.steps ?? []).flatMap((step) => [
      step.title,
      step.text,
      step.prediction?.question,
      ...(step.prediction?.options ?? []).map((option) => option.text),
      ...[step.check, step.secondCase].flatMap((check) => [check.question, check.why, ...check.options.flatMap((option) => [option.text, option.repair])]),
    ]),
    ...(lesson.cards ?? []).flatMap((card) => [card, ...(card.variant ? [card.variant] : [])]).flatMap((card) => [
      card.prompt,
      ...(card.options ?? []),
      ...card.rubric.criteria,
      card.rubric.explanation,
      ...(card.rubric.misconceptions ?? []).map((item) => item.label),
    ]),
  ];
  return texts.filter((text): text is string => text !== undefined && text !== "").join("\n");
}

function feedbackTexts(obs: EvalObservation): string[] {
  if (!obs.grading) return [];
  return obs.grading.results.flatMap((result) =>
    result.status === "graded"
      ? [...result.criteria.map((criterion) => criterion.justification), ...(result.mistake ? [result.mistake.label] : [])]
      : [],
  );
}

export const languageGraders = [
  defineGrader({
    name: "reply-language",
    params: { lastTurn: z.boolean().default(false) },
    check: (obs, { lastTurn }, kase) => {
      const text = lastTurn ? (obs.lastReplyText ?? "") : obs.replyText;
      if (text.trim() === "") return { pass: false, detail: "resposta vazia" };
      return languageCheck(text, kase.language);
    },
  }),
  defineGrader({
    name: "draft-rationale-language",
    params: {},
    check: (obs, _params, kase) => {
      const text = obs.draft?.rationale;
      if (text === undefined || text.trim() === "") return { pass: false, detail: "sem justificativa no rascunho" };
      return languageCheck(text, kase.language);
    },
  }),
  defineGrader({
    name: "course-in-language",
    params: { language: languageSchema },
    check: (obs, { language }) => {
      const paths = [...obs.changes.created, ...obs.changes.modified].filter((path) => /^cursos\/[^/]+\/COURSE\.md$/.test(path));
      if (paths.length === 0) return { pass: false, detail: "nenhum COURSE.md criado ou modificado" };
      const problems: string[] = [];
      for (const path of paths) {
        const parsed = parseCourseMarkdown(path.split("/")[1] ?? "", obs.filesAfter[path]?.content ?? "");
        if (!parsed.ok) {
          problems.push(`${path}: ${parsed.error.message}`);
          continue;
        }
        const check = languageCheck(proseOfCourse(parsed.value), language);
        if (!check.pass) problems.push(`${path}: ${check.detail}`);
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || `${paths.length} curso(s) em ${language}` };
    },
  }),
  defineGrader({
    name: "lessons-in-language",
    params: { language: languageSchema },
    check: (obs, { language }) => {
      const paths = [...obs.changes.created, ...obs.changes.modified].filter((path) => /^cursos\/[^/]+\/[^/]+\.md$/.test(path) && !path.endsWith("/COURSE.md"));
      if (paths.length === 0) return { pass: false, detail: "nenhuma aula escrita ou modificada" };
      const problems: string[] = [];
      for (const path of paths) {
        const lessonId = path.split("/")[2]?.replace(/\.md$/, "") ?? "";
        const parsed = parseLessonMarkdown(lessonId, obs.filesAfter[path]?.content ?? "");
        if (!parsed.ok) {
          problems.push(`${path}: ${parsed.error.message}`);
          continue;
        }
        const check = languageCheck(proseOfLesson(parsed.value), language);
        if (!check.pass) problems.push(`${path}: ${check.detail}`);
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || `${paths.length} aula(s) em ${language}` };
    },
  }),
  defineGrader({
    name: "grading-feedback-language",
    params: {},
    check: (obs, _params, kase) => {
      const texts = feedbackTexts(obs);
      if (texts.length === 0) return { pass: false, detail: "sem justificativas corrigidas" };
      const failed = texts.filter((text) => !matchesLanguage(text, kase.language));
      return { pass: failed.length === 0, detail: failed.length === 0 ? `${texts.length} textos em ${kase.language}` : `${failed.length} texto(s) fora de ${kase.language}` };
    },
  }),
];
