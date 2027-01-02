import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Course, OutlineItem } from "../course/course.types.ts";
import { sampleCards, sampleLesson, sampleSteps } from "../lesson/lesson.test-data.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { askedIn } from "../lesson/step-answers.schema.ts";
import type { StepAnswersFile } from "../lesson/step-answers.types.ts";
import { newReviewCard } from "../review/review.rules.ts";
import type { ReviewState } from "../review/review.types.ts";
import type { TodaySession } from "../session/session.types.ts";
import { courseEvidence } from "./course-evidence.rules.ts";
import { courseEvidenceSchema } from "./evidence.schema.ts";

const now = new Date(2026, 11, 20, 18);
const day = (n: number) => new Date(2026, 11, n, 12);

const item = (id: string, ...requires: string[]): OutlineItem => ({ id, title: `Aula ${id}`, concepts: [{ id: `k-${id}`, label: id, requires: requires.map((r) => `k-${r}`) }] });

const course = (...outline: OutlineItem[]): Course => ({ id: "c", title: "Curso", goal: "g", description: "", createdAt: "2026-11-01", outline });

const answer = (lessonId: string, n: number, score: number, cardId?: string): Assessment => ({
  id: `${lessonId}@${cardId ?? ""}${n}`,
  item: cardId === undefined ? { target: "exercise", courseId: "c", lessonId } : { target: "card", courseId: "c", lessonId, cardId },
  answer: { text: "r", confidence: "certeza" },
  answeredAt: day(n).toISOString(),
  elapsedMs: null,
  status: "corrigida",
  score,
  option: null,
  criteria: [],
  gradedBy: null,
  gradedAt: null,
});

type Kind = "wrong" | "due" | "proven" | "waiting";

/** Aulas concluídas no estado pedido; as demais do plano ficam por fazer. */
function build(plan: Course, states: Record<string, Kind>, options: { unwritten?: string[]; concepts?: Record<string, string[]>; session?: TodaySession; extra?: Assessment[]; answered?: StepAnswersFile["lessons"] } = {}) {
  const assessments: Assessment[] = [...(options.extra ?? [])];
  const cards: ReviewState["cards"] = {};
  for (const [id, kind] of Object.entries(states)) {
    if (kind === "wrong") {
      assessments.push(answer(id, 2, 0));
      continue;
    }
    const right = answer(id, 10, 100, "chave");
    assessments.push(answer(id, 2, 100), right);
    cards[`c/${id}#chave`] = {
      ...newReviewCard("texto", day(kind === "proven" ? 90 : 19)),
      pendingAssessmentId: kind === "waiting" ? "x" : null,
      log: [{ at: day(2).toISOString(), rating: 3, assessmentId: null }, { at: right.answeredAt, rating: 3, assessmentId: right.id }],
    };
  }
  assessments.sort((a, b) => a.answeredAt.localeCompare(b.answeredAt));
  const lessons = new Map<string, Lesson>(
    plan.outline.filter((o) => !options.unwritten?.includes(o.id)).map((o) => [o.id, sampleLesson({ id: o.id, title: o.title, cards: sampleCards(), steps: sampleSteps(), concepts: options.concepts?.[o.id] })]),
  );
  const progress = { version: 1 as const, lessons: Object.fromEntries(Object.keys(states).map((id) => [`c/${id}`, { completedAt: day(2).toISOString() }])) };
  const evidence = courseEvidence({ course: plan, lessons, assessments, reviewState: { version: 1, cards }, fragile: [], session: options.session ?? null, progress, stepAnswers: { version: 1, lessons: options.answered ?? {} }, now });
  expect(courseEvidenceSchema.parse(evidence)).toEqual(evidence);
  return evidence;
}

describe("courseEvidence", () => {
  it("aponta a base direta ou indireta que pede revisão, com o motivo e quantas aulas dependem dela", () => {
    const e = build(course(item("01-a"), item("02-b", "01-a"), item("03-c", "02-b"), item("04-d", "03-c")), { "01-a": "due", "02-b": "proven" });
    expect(e.nextLesson).toEqual({ lessonId: "03-c", title: "Aula 03-c", written: true });
    expect(e.weakBase).toEqual({ lessonId: "01-a", title: "Aula 01-a", reason: "review_due", action: "review", wrongAt: null, mistake: null, dependents: 3 });
    expect(e.lessons.map((l) => [l.lessonId, l.state, l.requires, l.dependents])).toEqual([
      ["01-a", "review_due", [], 3],
      ["02-b", "proven", ["01-a"], 2],
      ["03-c", "none", ["02-b"], 1],
      ["04-d", "none", ["03-c"], 0],
    ]);
  });

  it("a base com cartões na revisão de hoje vem antes da que só resta reler, mesmo com erro nesta", () => {
    const e = build(course(item("01-a"), item("02-b", "01-a"), item("03-c", "02-b")), { "01-a": "due", "02-b": "wrong" });
    expect(e.weakBase).toMatchObject({ lessonId: "01-a", reason: "review_due", action: "review" });
  });

  it("entre as que estão na revisão, erro vem antes de vencido, mesmo com menos dependentes", () => {
    const wrongCard = answer("02-b", 19, 0, "chave");
    const e = build(course(item("01-a"), item("02-b", "01-a"), item("03-c", "02-b")), { "01-a": "due", "02-b": "due" }, { extra: [wrongCard] });
    expect(e.weakBase).toEqual({ lessonId: "02-b", title: "Aula 02-b", reason: "wrong_last", action: "review", wrongAt: null, mistake: null, dependents: 1 });
  });

  describe("o que fazer pela base em que o aluno errou", () => {
    const plan = course(item("01-a"), item("02-b", "01-a"));
    const wrong = { ...answer("01-a", 15, 0, "chave"), mistake: { id: "troca", label: "Troca causa e efeito" } };
    const reviewed = (status: "pending" | "answered"): TodaySession => ({
      version: 1,
      date: "2026-12-20",
      source: "fallback",
      rationale: "",
      notice: null,
      generation: { state: "skipped", attemptedAt: null, finishedAt: null, errorKind: null },
      items: [{ id: "r", kind: "review", title: "r", minutes: 2, status: status === "pending" ? "pending" : "done", lessonRef: { courseId: "c", lessonId: "01-a" }, cards: [{ id: "chave", kind: "texto", prompt: "?", status }] }],
    });
    const today = (score: number) => answer("01-a", 20, score, "chave");

    it.each([
      // "due" tem o cartão vencido; "proven", o cartão agendado para outro dia.
      { name: "cartão na revisão de hoje: revisar, sem nomear o erro", kind: "due", extra: [wrong], session: reviewed("pending"), expected: { action: "review", wrongAt: null, mistake: null } },
      { name: "sessão ainda não montada: o vencido já conta", kind: "due", extra: [wrong], expected: { action: "review", mistake: null } },
      { name: "cartão só para outro dia: reler, com o erro", kind: "proven", extra: [wrong], expected: { action: "read", wrongAt: wrong.answeredAt, mistake: "Troca causa e efeito" } },
      { name: "erro sem nome: reler mesmo assim", kind: "proven", extra: [answer("01-a", 15, 0, "chave")], expected: { action: "read", mistake: null } },
      { name: "acertou depois: resolvido", kind: "proven", extra: [wrong, answer("01-a", 16, 100, "chave")], expected: null },
      { name: "reviu hoje e errou de novo: o cartão volta outro dia, sem pedir mais nada hoje", kind: "proven", extra: [wrong, today(0)], session: reviewed("answered"), expected: null },
      { name: "reviu hoje e a correção não saiu: nada mais hoje", kind: "proven", extra: [wrong, { ...today(0), status: "pendente", score: null }], session: reviewed("answered"), expected: null },
      { name: "reviu hoje e só depois errou o exercício: a revisão não cobriu esse erro", kind: "proven", extra: [{ ...today(100), answeredAt: new Date(2026, 11, 20, 9).toISOString() }, answer("01-a", 20, 0)], session: reviewed("answered"), expected: { action: "read", wrongAt: day(20).toISOString() } },
      { name: "vencido, mas fora da sessão de hoje: não há o que abrir", kind: "due", extra: [], session: { ...reviewed("answered"), items: [] }, expected: null },
    ] as { name: string; kind: Kind; extra: Assessment[]; session?: TodaySession; expected: object | null }[])("$name", ({ kind, extra, session, expected }) => {
      const { weakBase } = build(plan, { "01-a": kind }, { extra, session });
      if (expected === null) expect(weakBase).toBeNull();
      else expect(weakBase).toMatchObject({ lessonId: "01-a", ...expected });
    });

    it("com um cartão antecipado dela ainda por responder hoje, pede para reler sem nomear o erro", () => {
      expect(build(plan, { "01-a": "proven" }, { extra: [wrong as Assessment], session: reviewed("pending") }).weakBase).toMatchObject({ action: "read", wrongAt: wrong.answeredAt, mistake: null });
    });

    it("aula nova com o exercício enviado não volta para a base", () => {
      expect(build(plan, { "01-a": "wrong" }, { extra: [answer("02-b", 20, 0)] }).weakBase).toBeNull();
    });

    it("aula nova com um passo já respondido não volta para reler a base, mas a revisão do dia continua", () => {
      const step = sampleSteps()[0]!;
      const answered = (asked: string) => ({ "c/02-b": { [step.id]: { asked, check: 1, at: { check: day(20).toISOString() } } } });
      expect(build(plan, { "01-a": "wrong" }, { answered: answered(askedIn(step)) }).weakBase).toBeNull();
      expect(build(plan, { "01-a": "due" }, { answered: answered(askedIn(step)) }).weakBase).toMatchObject({ action: "review" });
      // A aula mudou a pergunta: a resposta não vale mais, e a aula nova volta a estar por começar.
      expect(build(plan, { "01-a": "wrong" }, { answered: answered("outra pergunta") }).weakBase).toMatchObject({ action: "read" });
    });

    it("base que não abre não é sugerida para reler", () => {
      expect(build(plan, { "01-a": "wrong" }, { unwritten: ["01-a"] }).weakBase).toBeNull();
    });
  });

  it("no mesmo estado, vem a que tem mais dependentes e, no empate, a primeira do plano", () => {
    const plan = (...extra: OutlineItem[]) => course(item("01-a"), item("02-b"), item("03-c", "01-a", "02-b"), ...extra);
    expect(build(plan(item("04-d", "02-b")), { "01-a": "wrong", "02-b": "wrong" }).weakBase?.lessonId).toBe("02-b");
    expect(build(plan(), { "01-a": "wrong", "02-b": "wrong" }).weakBase?.lessonId).toBe("01-a");
  });

  it("traz as outras bases para reler depois da primeira", () => {
    const e = build(course(item("01-a"), item("02-b"), item("03-c", "01-a", "02-b")), { "01-a": "wrong", "02-b": "wrong" });
    expect(e.weakBase?.lessonId).toBe("01-a");
    expect(e.otherBases.map((base) => base.lessonId)).toEqual(["02-b"]);
  });

  it("aula fraca de que a próxima não depende não é base, e a próxima segue sugerida", () => {
    const e = build(course(item("01-a"), item("02-b"), item("03-c", "02-b")), { "01-a": "wrong", "02-b": "proven" });
    expect(e.weakBase).toBeNull();
    expect(e.nextLesson?.lessonId).toBe("03-c");
  });

  it("base com a única resposta vencida à espera da correção não é sugerida", () => {
    const e = build(course(item("01-a"), item("02-b", "01-a")), { "01-a": "waiting" });
    expect(e.lessons[0]).toMatchObject({ state: "review_due", cards: { due: 0, waiting: 1 } });
    expect(e.weakBase).toBeNull();
  });

  it("a próxima aula pode ser só planejada, e com tudo concluído não há próxima", () => {
    const plan = course(item("01-a"), item("02-b", "01-a"));
    const e = build(plan, { "01-a": "wrong" }, { unwritten: ["02-b"] });
    expect(e.nextLesson).toEqual({ lessonId: "02-b", title: "Aula 02-b", written: false });
    expect(e.weakBase?.lessonId).toBe("01-a");
    expect(build(plan, { "01-a": "wrong", "02-b": "wrong" })).toMatchObject({ nextLesson: null, weakBase: null });
  });

  it("requires para conceito inexistente é ignorado", () => {
    const e = build(course(item("01-a", "99-z"), item("02-b", "99-z", "01-a")), { "01-a": "wrong" });
    expect(e.lessons.map((l) => l.requires)).toEqual([[], ["01-a"]]);
    expect(e.weakBase?.dependents).toBe(1);
  });

  it("conceito do plano que a aula escrita trocou ainda liga as aulas, e o que outra aula escrita assumiu liga a ela", () => {
    const plan = course(item("01-a"), item("02-b"), item("03-c", "01-a"));
    const replaced = build(plan, { "01-a": "wrong", "02-b": "proven" }, { concepts: { "01-a": ["outro"] } });
    expect(replaced.lessons.map((l) => l.requires)).toEqual([[], [], ["01-a"]]);
    expect(replaced.weakBase?.lessonId).toBe("01-a");
    const moved = build(plan, { "01-a": "wrong", "02-b": "proven" }, { concepts: { "01-a": ["outro"], "02-b": ["k-01-a"] } });
    expect(moved.lessons.map((l) => l.requires)).toEqual([[], [], ["02-b"]]);
  });

  it("aula escrita que só repete o conceito de outra mantém o que o plano exigia dela", () => {
    const e = build(course(item("01-a"), item("02-b", "01-a")), { "01-a": "wrong" }, { concepts: { "01-a": ["igual"], "02-b": ["igual"] } });
    expect(e.lessons.map((l) => l.requires)).toEqual([[], ["01-a"]]);
  });

  it("requires em ciclo termina e nunca conta a própria aula", () => {
    const e = build(course(item("01-a", "03-c", "01-a"), item("02-b", "01-a"), item("03-c", "02-b")), { "01-a": "wrong" });
    expect(e.lessons.map((l) => l.dependents)).toEqual([2, 2, 2]);
    expect(e.nextLesson?.lessonId).toBe("02-b");
    expect(e.weakBase?.lessonId).toBe("01-a");
  });

  it("aula que saiu do plano some da lista, e curso sem conceitos não tem base", () => {
    const e = build(course({ id: "02-b", title: "Aula 02-b" }), { "01-a": "wrong" });
    expect(e.lessons.map((l) => l.lessonId)).toEqual(["02-b"]);
    expect(e.weakBase).toBeNull();
  });
});
