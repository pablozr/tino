import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Course } from "../course/course.types.ts";
import { sampleLesson } from "../lesson/lesson.test-data.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { applyRating, emptyReviewState, newReviewCard } from "../review/review.rules.ts";
import type { ReviewState } from "../review/review.types.ts";
import { trailSchema } from "./trail.schema.ts";
import { buildTrail, resolveTrailUnits, unlinkedRequires, writtenLessonConcepts } from "./trail.rules.ts";
import type { BuildTrailInput } from "./trail.types.ts";

function assessment(courseId: string, lessonId: string, score: number): Assessment {
  return {
    id: `${courseId}/${lessonId}#exercise@${score}`,
    item: { target: "exercise", courseId, lessonId },
    answer: { text: "x" },
    answeredAt: "2026-11-30T10:00:00-03:00",
    elapsedMs: null,
    status: "corrigida",
    score,
    option: null,
    criteria: [],
    gradedBy: null,
    gradedAt: null,
  };
}

const course: Course = {
  id: "c",
  title: "Curso",
  goal: "g",
  createdAt: "2026-11-30",
  description: "",
  outline: [
    {
      id: "01-base",
      title: "Base",
      concepts: [
        { id: "a", label: "A" },
        { id: "b", label: "B", requires: ["a"] },
      ],
    },
    {
      id: "02-meio",
      title: "Meio",
      concepts: [
        { id: "c", label: "C", requires: ["b"] },
        { id: "d", label: "D", requires: ["a"] },
      ],
    },
    { id: "03-fim", title: "Fim", concepts: [{ id: "e", label: "E", requires: ["c", "d"] }] },
  ],
};

const T0 = new Date("2026-12-01T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function reviewedOnce(lessonId: string, rating: 1 | 3): ReviewState {
  return { version: 1, cards: { [`c/${lessonId}#check`]: applyRating(newReviewCard("texto", T0), rating, T0, null) } };
}

function trailOf(overrides: Partial<BuildTrailInput> = {}) {
  const trail = buildTrail({
    course,
    lessons: new Map(),
    otherLessons: new Map(),
    assessments: [],
    completedLessonIds: new Set(),
    reviewState: emptyReviewState(),
    now: T0,
    ...overrides,
  });
  return { trail, state: (id: string) => trail.units.flatMap((u) => u.nodes).find((n) => n.id === id)?.state };
}

const written = (id: string, concepts?: string[]): [string, Lesson] => [id, sampleLesson({ id, title: `Aula ${id}`, concepts })];

describe("buildTrail", () => {
  it("calcula os cinco estados", () => {
    const { trail, state } = trailOf({
      lessons: new Map([written("01-base"), written("02-meio")]),
      assessments: [
        assessment("c", "01-base", 90),
        assessment("c", "01-base", 85),
        assessment("c", "02-meio", 50),
        assessment("c", "03-fim", 70),
      ],
    });
    expect(trailSchema.safeParse(trail).success).toBe(true);
    expect(state("a")).toBe("firme");
    expect(state("b")).toBe("firme");
    expect(state("c")).toBe("fragil");
    expect(state("d")).toBe("fragil");
    expect(state("e")).toBe("trancado");
    expect(trailOf().state("a")).toBe("liberado");
    expect(trailOf().state("b")).toBe("trancado");
    const andamento = trailOf({ lessons: new Map([written("01-base")]), assessments: [assessment("c", "01-base", 70)] });
    expect(andamento.state("a")).toBe("andamento");
  });

  it("o esquecimento tira o conceito de firme e a falha o deixa frágil", () => {
    const base = { lessons: new Map([written("01-base")]), assessments: [assessment("c", "01-base", 90), assessment("c", "01-base", 90)] };
    const good = { ...base, reviewState: reviewedOnce("01-base", 3) };
    expect(trailOf({ ...good, now: new Date(T0.getTime() + 2 * DAY_MS) }).state("a")).toBe("firme");
    expect(trailOf({ ...good, now: new Date(T0.getTime() + 30 * DAY_MS) }).state("a")).toBe("andamento");
    const again = { ...base, reviewState: reviewedOnce("01-base", 1), now: new Date(T0.getTime() + 30 * DAY_MS) };
    expect(trailOf(again).state("a")).toBe("fragil");
  });

  it("aula concluída sem nota fica em andamento e libera o dependente", () => {
    const { state } = trailOf({ completedLessonIds: new Set(["01-base"]) });
    expect(state("a")).toBe("andamento");
    expect(state("b")).toBe("andamento");
    expect(state("c")).toBe("liberado");
    expect(state("d")).toBe("liberado");
    expect(state("e")).toBe("trancado");
  });

  it("aula escrita sem concepts usa o plano para a nota", () => {
    const { state } = trailOf({
      lessons: new Map([written("01-base")]),
      assessments: [assessment("c", "01-base", 95), assessment("c", "01-base", 90)],
    });
    expect(state("a")).toBe("firme");
    expect(state("b")).toBe("firme");
  });

  it("id novo da aula usa o id como rótulo e a união dos requires do item", () => {
    const { trail, state } = trailOf({ lessons: new Map([written("02-meio", ["c", "novo-conceito"])]) });
    const node = trail.units[1]!.nodes.find((n) => n.id === "novo-conceito")!;
    expect(node.label).toBe("novo conceito");
    expect(node.requires.sort()).toEqual(["a", "b"]);
    expect(state("d")).toBeUndefined();
  });

  it("conceito removido pela aula some e requires para ele é ignorado", () => {
    const { trail } = trailOf({ lessons: new Map([written("01-base", ["a"])]) });
    expect(trail.units[0]!.nodes.map((n) => n.id)).toEqual(["a"]);
    const c = trail.units[1]!.nodes.find((n) => n.id === "c")!;
    expect(c.requires).toEqual([]);
  });

  it("id repetido entre unidades vale o primeiro e unidade vazia vira lessonOnly", () => {
    const { trail } = trailOf({ lessons: new Map([written("03-fim", ["a"])]) });
    expect(trail.units[2]!.nodes).toEqual([{ id: "03-fim", label: "Fim", requires: [], lessonOnly: true, state: "liberado" }]);
  });

  it("conceito firme em outro curso aparece firme", () => {
    const { state } = trailOf({
      otherLessons: new Map([["x/01", { title: "Outra", concepts: ["a"] }]]),
      assessments: [assessment("x", "01", 90), assessment("x", "01", 90)],
    });
    expect(state("a")).toBe("firme");
    expect(state("b")).toBe("liberado");
  });

  it("aula fora do outline fica fora", () => {
    const { trail } = trailOf({ lessons: new Map([written("99-extra", ["zzz"])]), completedLessonIds: new Set(["99-extra"]) });
    expect(trail.units.map((u) => u.lessonId)).toEqual(["01-base", "02-meio", "03-fim"]);
    expect(trail.units.flatMap((u) => u.nodes).some((n) => n.id === "zzz")).toBe(false);
  });

  it("o próximo passo pula frágil, cai em andamento sem liberado e é nulo no fim", () => {
    const base = { lessons: new Map([written("01-base")]) };
    const firm = [assessment("c", "01-base", 90), assessment("c", "01-base", 90)];
    expect(trailOf(base).trail.next).toEqual({ lessonId: "01-base", nodeId: "a" });
    expect(trailOf({ ...base, assessments: firm }).trail.next).toEqual({ lessonId: "02-meio", nodeId: "c" });

    const fragile = trailOf({ ...base, assessments: [assessment("c", "01-base", 30)] });
    expect(fragile.state("a")).toBe("fragil");
    expect(fragile.trail.next).toBeNull();

    const only: Course = { ...course, outline: [{ id: "01-base", title: "Base", concepts: [{ id: "a", label: "A" }] }] };
    const doing = trailOf({ course: only, completedLessonIds: new Set(["01-base"]) });
    expect(doing.trail.next).toEqual({ lessonId: "01-base", nodeId: "a" });
    const done = trailOf({ course: only, assessments: [], lessons: new Map([written("01-base")]), otherLessons: new Map() });
    expect(done.trail.next).toEqual({ lessonId: "01-base", nodeId: "a" });
    const finished = trailOf({
      course: only,
      lessons: new Map([written("01-base")]),
      assessments: [assessment("c", "01-base", 90), assessment("c", "01-base", 90)],
    });
    expect(finished.trail.next).toBeNull();
  });

  it("classifica o mapa como none, partial ou full", () => {
    const none: Course = { ...course, outline: course.outline.map(({ concepts: _c, ...item }) => item) };
    expect(trailOf({ course: none }).trail.mapped).toBe("none");
    expect(trailOf({ course: { ...course, outline: [course.outline[0]!, { id: "02-meio", title: "Meio" }] } }).trail.mapped).toBe("partial");
    expect(trailOf().trail.mapped).toBe("full");
  });

  it("usa o título da aula como estatística de nó lessonOnly", () => {
    const none: Course = { ...course, outline: [{ id: "01-base", title: "Base" }] };
    const lesson = sampleLesson({ id: "01-base", title: "Base" });
    const { trail } = trailOf({
      course: none,
      lessons: new Map([["01-base", { ...lesson, concepts: undefined }]]),
      assessments: [assessment("c", "01-base", 90), assessment("c", "01-base", 90)],
    });
    expect(trail.units[0]!.nodes[0]).toMatchObject({ lessonOnly: true, state: "firme" });
  });
});

describe("writtenLessonConcepts", () => {
  it("keys by course/lesson, prefers the written concepts, falls back to the plan and skips unwritten items", () => {
    const lessons = new Map([written("01-base", ["x", "y"]), written("02-meio")]);
    const map = writtenLessonConcepts({ ...course, outline: [...course.outline, { id: "03-sem-aula", title: "Sem aula" }] }, lessons);
    expect([...map.keys()]).toEqual(["c/01-base", "c/02-meio"]);
    expect(map.get("c/01-base")).toEqual({ title: "Aula 01-base", concepts: ["x", "y"] });
    expect(map.get("c/02-meio")).toEqual({ title: "Aula 02-meio", concepts: ["c", "d"] });
  });
});

describe("resolveTrailUnits", () => {
  const lessonWith = (concepts?: string[]) => ({ concepts });

  it("mantém o require para conceito de fora do curso", () => {
    const outside: Course = { ...course, outline: [{ id: "01-base", title: "Base", concepts: [{ id: "a", label: "A", requires: ["fora"] }] }] };
    expect(resolveTrailUnits(outside, new Map())[0]!.nodes[0]!.requires).toEqual(["fora"]);
  });

  it("concepts da aula escrita trocam os do plano", () => {
    const units = resolveTrailUnits(course, new Map([["01-base", lessonWith(["a"])]]));
    expect(units[0]!.nodes.map((n) => n.id)).toEqual(["a"]);
  });

  it("id novo ganha rótulo derivado e os requires do item", () => {
    const units = resolveTrailUnits(course, new Map([["02-meio", lessonWith(["novo-conceito"])]]));
    expect(units[1]!.nodes).toEqual([{ id: "novo-conceito", label: "novo conceito", requires: ["b", "a"], lessonOnly: false }]);
  });

  it("item sem conceitos vira nó lessonOnly", () => {
    const none: Course = { ...course, outline: [{ id: "01-base", title: "Base" }] };
    expect(resolveTrailUnits(none, new Map())[0]!.nodes).toEqual([{ id: "01-base", label: "Base", requires: [], lessonOnly: true }]);
  });
});

describe("unlinkedRequires", () => {
  it("plano e aulas de acordo não deixam nada sem ligação", () => {
    expect(unlinkedRequires(course, new Map()).size).toBe(0);
  });

  it("aponta a aula do plano quando o conceito exigido sumiu", () => {
    const lost = unlinkedRequires(course, new Map([["01-base", { concepts: ["a"] }]]));
    expect(lost.get("02-meio")).toEqual([{ concept: "B", lessonId: "01-base", title: "Base" }]);
    expect(lost.has("01-base")).toBe(false);
  });
});
