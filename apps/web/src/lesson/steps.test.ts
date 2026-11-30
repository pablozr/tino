import type { SessionItem } from "@tino/core";
import { describe, expect, it } from "vitest";
import { nextPendingHref, stepHref, stepIndex } from "./steps.ts";

const ref = (lessonId: string) => ({ courseId: "sd", lessonId });
const items: SessionItem[] = [
  { id: "a", kind: "recall", title: "Revisão", minutes: 5, status: "pending", lessonRef: ref("01-cap"), question: "q", answer: "r" },
  { id: "b", kind: "lesson", title: "Filas", minutes: 15, status: "pending", lessonRef: ref("02-filas") },
  { id: "c", kind: "lesson", title: "Sagas", minutes: 15, status: "pending", lessonRef: ref("03-sagas") },
];

describe("passos da sessão", () => {
  it("acha o passo só entre as aulas, não entre as revisões", () => {
    expect(stepIndex(items, ref("02-filas"))).toBe(1);
    expect(stepIndex(items, ref("01-cap"))).toBe(-1);
  });

  it("aula abre no player e revisão abre em Hoje", () => {
    expect(stepHref(items[1]!)).toBe("#/aula/sd/02-filas?from=today");
    expect(stepHref(items[0]!)).toBe("#/hoje");
  });

  it("depois de concluir vai ao próximo pendente e, sem ele, a Hoje", () => {
    expect(nextPendingHref(items, ref("02-filas"))).toBe("#/hoje");
    expect(nextPendingHref(items.slice(1), ref("02-filas"))).toBe("#/aula/sd/03-sagas?from=today");
    expect(nextPendingHref(items.slice(1, 2), ref("02-filas"))).toBe("#/hoje");
  });
});
