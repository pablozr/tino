import type { LessonStep } from "@tino/core";
import { askedIn, currentProgress, isFragile, stepPhase } from "@tino/core/lesson/step-answers.schema.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { advance, openSteps, readProgress, releaseAll, saveProgress, stepsDone } from "./step-progress.ts";

type StepAnswers = Parameters<typeof advance>[1];
type StepMove = Parameters<typeof advance>[2];

const question = {
  question: "E agora?",
  options: [
    { text: "Errada A", correct: false, repair: "Conserto A" },
    { text: "Certa", correct: true },
    { text: "Errada B", correct: false, repair: "Conserto B" },
  ],
  why: "Porque sim.",
};
const step: LessonStep = {
  id: "um",
  title: "Primeiro passo",
  text: "Explicação.",
  prediction: { question: "O que acontece?", options: [{ text: "A", correct: false }, { text: "B", correct: true }, { text: "C", correct: false }] },
  check: question,
  secondCase: question,
};
const withoutPrediction: LessonStep = { ...step, id: "dois", prediction: undefined };
const play = (on: LessonStep, ...moves: StepMove[]) => moves.reduce<StepAnswers>((answers, move) => advance(on, answers, move), {});

describe("avanço dentro do passo", () => {
  it("começa no palpite, e vai direto à checagem se não há palpite", () => {
    expect(stepPhase(step, {})).toBe("prediction");
    expect(stepPhase(withoutPrediction, {})).toBe("check");
  });

  it("qualquer palpite, ou pular, abre a explicação e a checagem", () => {
    expect(stepPhase(step, play(step, { kind: "predict", option: 1 }))).toBe("check");
    expect(stepPhase(step, play(step, { kind: "predict", option: 2 }))).toBe("check");
    expect(stepPhase(step, play(step, { kind: "skipPrediction" }))).toBe("check");
  });

  it("acertar a checagem encerra o passo sem segundo caso", () => {
    const answers = play(withoutPrediction, { kind: "check", option: 2 });
    expect(stepPhase(withoutPrediction, answers)).toBe("answered");
    expect(isFragile(withoutPrediction, answers)).toBe(false);
  });

  it("errar abre o segundo caso, e acertar nele não deixa o passo frágil", () => {
    const missed = play(withoutPrediction, { kind: "check", option: 3 });
    expect(stepPhase(withoutPrediction, missed)).toBe("secondCase");
    const recovered = advance(withoutPrediction, missed, { kind: "second", option: 2 });
    expect(stepPhase(withoutPrediction, recovered)).toBe("answered");
    expect(isFragile(withoutPrediction, recovered)).toBe(false);
  });

  it("errar os dois marca o passo como frágil e ainda deixa seguir", () => {
    const answers = play(withoutPrediction, { kind: "check", option: 1 }, { kind: "second", option: 3 });
    expect(stepPhase(withoutPrediction, answers)).toBe("answered");
    expect(isFragile(withoutPrediction, answers)).toBe(true);
    expect(advance(withoutPrediction, answers, { kind: "continue" }).done).toBe(true);
  });

  it("ignora lance fora de hora: a primeira resposta vale e ninguém pula a checagem", () => {
    expect(play(step, { kind: "check", option: 2 })).toEqual({});
    expect(play(step, { kind: "skipPrediction" }, { kind: "continue" })).toEqual({ prediction: "skipped" });
    expect(play(withoutPrediction, { kind: "check", option: 2 }, { kind: "check", option: 1 })).toEqual({ check: 2 });
    expect(play(withoutPrediction, { kind: "check", option: 2 }, { kind: "second", option: 1 })).toEqual({ check: 2 });
  });
});

describe("avanço entre passos", () => {
  const steps = [step, withoutPrediction];

  it("o passo seguinte só abre quando o atual é concluído", () => {
    expect(openSteps(steps, {})).toBe(1);
    expect(openSteps(steps, { um: { prediction: 2, check: 2 } })).toBe(1);
    expect(openSteps(steps, { um: { prediction: 2, check: 2, done: true } })).toBe(2);
    expect(stepsDone(steps, { um: { prediction: 2, check: 2, done: true } })).toBe(false);
    expect(stepsDone(steps, { um: { check: 2, done: true }, dois: { check: 2, done: true } })).toBe(true);
  });

  it("aula já respondida ou concluída abre tudo, sem apagar o que foi respondido", () => {
    const progress = releaseAll(steps, { um: { prediction: 1, check: 3 } });
    expect(stepsDone(steps, progress)).toBe(true);
    expect(stepPhase(step, progress.um!)).toBe("secondCase");
    expect(stepPhase(step, releaseAll(steps, {}).um!)).toBe("check");
  });
});

describe("retomada", () => {
  const ref = { courseId: "sd", lessonId: "05-x" };
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
    return () => vi.unstubAllGlobals();
  });

  it("devolve o que foi guardado, separado por aula", () => {
    saveProgress(ref, { um: { prediction: "skipped", check: 3 } });
    expect(readProgress(ref)).toEqual({ um: { prediction: "skipped", check: 3 } });
    expect(readProgress({ ...ref, lessonId: "06-y" })).toEqual({});
  });

  it("esquece a resposta do passo cujas perguntas mudaram e mantém as outras", () => {
    const answers = { check: 2, done: true as const };
    const progress = { um: { ...answers, asked: askedIn(step) }, dois: { ...answers, asked: askedIn(withoutPrediction) } };
    const reordered = { ...step, check: { ...question, options: [...question.options].reverse() } };
    expect(currentProgress([reordered, withoutPrediction], progress)).toEqual({ dois: progress.dois });
    expect(currentProgress([{ ...step, text: "Outra explicação." }, withoutPrediction], progress)).toEqual(progress);
  });

  it("corrigir só a explicação ou o conserto não apaga o progresso", () => {
    const progress = { um: { check: 1, asked: askedIn(step) } };
    const reworded = { ...question, why: "Porque sim, e mais.", options: question.options.map((option) => (option.correct ? option : { ...option, repair: "Outro conserto" })) };
    expect(currentProgress([{ ...step, check: reworded, secondCase: reworded }], progress)).toEqual(progress);
  });

  it("dado estragado ou armazenamento bloqueado começa do zero, sem quebrar a tela", () => {
    localStorage.setItem("tino.lesson.steps:sd/05-x", "{");
    expect(readProgress(ref)).toEqual({});
    localStorage.setItem("tino.lesson.steps:sd/05-x", JSON.stringify({ um: { check: 9 } }));
    expect(readProgress(ref)).toEqual({});
    const blocked = () => { throw new Error("bloqueado"); };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    expect(readProgress(ref)).toEqual({});
    expect(() => saveProgress(ref, {})).not.toThrow();
  });
});
