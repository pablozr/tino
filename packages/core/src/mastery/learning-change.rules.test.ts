import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import { learningChanges } from "./learning-change.rules.ts";

type Answer = { card?: string; day: number; hour?: number; minute?: number; score: number | null; guess?: boolean };

// Hora local: o teste vale em qualquer fuso, e a virada de dia é a do relógio da pessoa.
function assessment({ card = "a", day, hour = 10, minute = 0, score, guess }: Answer): Assessment {
  const at = new Date(2027, 0, day, hour, minute).toISOString();
  return {
    id: `c/01-l#${card}@${at}`,
    item: { target: "card", courseId: "c", lessonId: "01-l", cardId: card },
    answer: { text: "", ...(guess ? { confidence: "chute" as const } : {}) },
    answeredAt: at,
    elapsedMs: 1000,
    status: score === null ? "pendente" : "corrigida",
    score,
    option: null,
    criteria: [],
    gradedBy: null,
    gradedAt: null,
  };
}

const prompts = new Map(["a", "b", "z"].map((id) => [`c/01-l#${id}`, `Pergunta ${id}`]));
const promptOf = (key: string) => prompts.get(key);
const today = { from: "2027-01-06", to: "2027-01-06" };

function run(answers: Answer[], period = today) {
  const { firmed, failing } = learningChanges({ assessments: answers.map(assessment), promptOf, ...period });
  return [firmed?.cardId ?? null, failing?.cardId ?? null];
}

describe("learningChanges", () => {
  const cases: [string, Answer[], [string | null, string | null]][] = [
    ["erro em dia anterior e acerto hoje", [{ day: 4, score: 0 }, { day: 6, score: 100 }], ["a", null]],
    ["acerto sem erro antes não é virada", [{ day: 4, score: 100 }, { day: 6, score: 100 }], [null, null]],
    ["primeira resposta certa", [{ day: 6, score: 100 }], [null, null]],
    ["acerto por chute não é virada", [{ day: 4, score: 0 }, { day: 6, score: 100, guess: true }], [null, null]],
    ["chute certo no meio não apaga o erro", [{ day: 4, score: 0 }, { day: 5, score: 100, guess: true }, { day: 6, score: 100 }], ["a", null]],
    ["já acertava desde ontem", [{ day: 4, score: 0 }, { day: 5, score: 100 }, { day: 6, score: 100 }], [null, null]],
    ["erro e acerto no mesmo dia", [{ day: 6, hour: 9, score: 0 }, { day: 6, hour: 11, score: 100 }], [null, null]],
    ["erro às 23h59 e acerto à meia-noite", [{ day: 5, hour: 23, minute: 59, score: 0 }, { day: 6, hour: 0, score: 100 }], ["a", null]],
    ["parcial hoje não diz nada", [{ day: 4, score: 0 }, { day: 6, score: 60 }], [null, null]],
    ["errou hoje e já tinha errado", [{ day: 4, score: 0 }, { day: 6, score: 0 }], [null, "a"]],
    ["errou hoje pela primeira vez", [{ day: 4, score: 100 }, { day: 6, score: 0 }], [null, null]],
    ["correção pendente hoje não conta", [{ day: 4, score: 0 }, { day: 6, score: null }], [null, null]],
    ["erro antigo pendente não conta como erro", [{ day: 4, score: null }, { day: 6, score: 0 }], [null, null]],
    ["sem resposta no período", [{ day: 4, score: 0 }, { day: 5, score: 0 }], [null, null]],
    ["um de cada", [{ day: 4, score: 0 }, { day: 6, score: 100 }, { card: "b", day: 4, score: 0 }, { card: "b", day: 6, score: 0 }], ["a", "b"]],
    ["vence quem errou mais vezes", [
      { day: 4, score: 0 }, { day: 6, score: 0 },
      { card: "b", day: 3, score: 0 }, { card: "b", day: 4, score: 0 }, { card: "b", day: 6, score: 0 },
    ], [null, "b"]],
    ["empate: a resposta mais recente", [
      { day: 4, score: 0 }, { day: 6, hour: 10, score: 0 },
      { card: "b", day: 4, score: 0 }, { card: "b", day: 6, hour: 11, score: 0 },
    ], [null, "b"]],
    ["empate total: a chave do cartão", [
      { card: "z", day: 4, score: 0 }, { card: "z", day: 6, score: 100 },
      { card: "b", day: 4, score: 0 }, { card: "b", day: 6, score: 100 },
    ], ["b", null]],
    ["cartão removido fica de fora", [{ card: "sumiu", day: 4, score: 0 }, { card: "sumiu", day: 6, score: 0 }], [null, null]],
  ];
  it.each(cases)("%s", (_name, answers, expected) => {
    expect(run(answers)).toEqual(expected);
  });

  const week = { from: "2027-01-04", to: "2027-01-10" };

  it("na semana, a virada vale mesmo com outros acertos depois", () => {
    expect(run([{ day: 4, score: 0 }, { day: 5, score: 100 }, { day: 8, score: 100 }], week)).toEqual(["a", null]);
  });

  it("na semana, quem já tinha firmado antes dela não entra", () => {
    expect(run([{ day: 1, score: 0 }, { day: 2, score: 100 }, { day: 8, score: 100 }], week)).toEqual([null, null]);
  });

  it("o erro da semana deixa de falhar se o acerto veio depois dela", () => {
    const errors: Answer[] = [{ day: 4, score: 0 }, { day: 7, score: 0 }];
    expect(run(errors, week)).toEqual([null, "a"]);
    expect(run([...errors, { day: 11, score: 100 }], week)).toEqual([null, null]);
    expect(run([...errors, { day: 11, score: 0 }], week)).toEqual([null, "a"]);
  });

  it("a mesma avaliação pendente e corrigida vale a corrigida", () => {
    const old = assessment({ day: 4, score: 0 });
    const graded = assessment({ day: 6, score: 100 });
    const waiting = { ...graded, status: "pendente" as const, score: null };
    expect(learningChanges({ assessments: [old, graded, waiting], promptOf, ...today }).firmed?.prompt).toBe("Pergunta a");
  });
});
