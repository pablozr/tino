import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openIndexDatabase } from "../schema/open-database.ts";
import { createFakeSource } from "../testing/fake-source.ts";
import { sampleCourse, sampleDiscovery, sampleLesson, sampleSession } from "../testing/sample-data.ts";
import type { Assessment, Course, ReviewState } from "@tino/core";
import { reconcile } from "./reconcile.ts";

const assessment = (id: string, item: Assessment["item"], score: number | null): Assessment => ({
  id,
  item,
  answer: { text: "resposta" },
  answeredAt: "2026-11-30T09:00:00-03:00",
  elapsedMs: null,
  status: score === null ? "pendente" : "corrigida",
  score,
  option: null,
  criteria: [],
  gradedBy: score === null ? null : { by: "core" },
  gradedAt: score === null ? null : "2026-11-30T09:00:01-03:00",
});

const conceptCourse = (): Course =>
  sampleCourse({
    outline: [
      { id: "03-filas", title: "Filas e idempotência", concepts: [{ id: "fila", label: "Fila" }] },
      { id: "04-outbox", title: "Outbox", concepts: [{ id: "entrega", label: "Entrega", requires: ["fila"] }] },
      { id: "05-resumo", title: "Resumo" },
    ],
  });

const reviewCard = (due: string, pendingAssessmentId: string | null = null): ReviewState["cards"][string] => ({
  kind: "texto",
  fsrs: { due, stability: 1, difficulty: 5, elapsedDays: 0, scheduledDays: 1, learningSteps: 0, reps: 1, lapses: 0, state: 2, lastReview: "2026-11-29T09:00:00-03:00" },
  pendingAssessmentId,
  log: [],
});

let db: DatabaseSync;
let vault: ReturnType<typeof createFakeSource>;
const now = new Date("2026-11-30T12:00:00.000Z");

beforeEach(() => {
  db = openIndexDatabase(":memory:", "vault");
  vault = createFakeSource();
  vault.putCourse(sampleCourse());
  vault.putLesson("sistemas", sampleLesson());
});

afterEach(() => db.close());

const sync = () => reconcile(db, vault.source, now);
const count = (sql: string) => Object.values(db.prepare(sql).get() ?? {})[0];

describe("reconcile", () => {
  it("indexa tudo na primeira vez e não muda nada na segunda", async () => {
    const first = await sync();
    expect(first).toMatchObject({ scanned: 2, added: 2, updated: 0, removed: 0, invalid: 0 });
    expect(count("SELECT count(*) FROM lessons")).toBe(1);
    expect(count("SELECT count(*) FROM outline_items")).toBe(2);

    const second = await sync();
    expect(second).toMatchObject({ scanned: 2, added: 0, updated: 0, removed: 0 });
  });

  it("reaproveita a leitura de documentos alterados ao montar as arestas", async () => {
    vault.putCourse(conceptCourse());
    vault.putLesson("sistemas", sampleLesson({ id: "04-outbox", concepts: ["entrega"] }));
    const readCourse = vi.spyOn(vault.source, "readCourse");
    const readLesson = vi.spyOn(vault.source, "readLesson");

    await sync();
    expect(readCourse).toHaveBeenCalledExactlyOnceWith("sistemas");
    expect(readLesson).toHaveBeenCalledTimes(2);
    expect(count("SELECT count(*) FROM concept_requires WHERE concept_id = 'entrega' AND requires_id = 'fila'")).toBe(1);

    readCourse.mockClear();
    readLesson.mockClear();
    vault.putLesson("sistemas", sampleLesson({ id: "04-outbox", title: "Outbox atualizado", concepts: ["entrega"] }));
    expect(await sync()).toMatchObject({ updated: 1 });
    expect(readCourse).toHaveBeenCalledExactlyOnceWith("sistemas");
    expect(readLesson.mock.calls.map(([ref]) => ref.lessonId).sort()).toEqual(["03-filas", "04-outbox"]);
    expect(count("SELECT count(*) FROM concept_requires WHERE concept_id = 'entrega' AND requires_id = 'fila'")).toBe(1);
  });

  it("editar uma aula reindexa só ela", async () => {
    await sync();
    vault.putLesson("sistemas", sampleLesson({ title: "Filas, de novo" }));
    const report = await sync();
    expect(report).toMatchObject({ added: 0, updated: 1, removed: 0 });
    expect(count("SELECT title FROM lessons")).toBe("Filas, de novo");
    expect(count("SELECT count(*) FROM search WHERE kind = 'lesson'")).toBe(1);
  });

  it("desfaz a sincronização inteira se a gravação de um documento falhar", async () => {
    await sync();
    const course = sampleCourse();
    const lesson = sampleLesson();
    vault.putCourse({ ...course, title: "Curso revisado" });
    vault.putLesson(course.id, { ...lesson, title: "Aula revisada" });
    db.exec(`CREATE TRIGGER reject_lesson AFTER UPDATE ON documents
      WHEN NEW.kind = 'lesson'
      BEGIN SELECT RAISE(ABORT, 'Falha de gravação fictícia'); END`);

    await expect(sync()).rejects.toThrow("Falha de gravação fictícia");
    expect(db.prepare("SELECT title FROM courses").get()).toEqual({ title: course.title });
    expect(db.prepare("SELECT title FROM lessons").get()).toEqual({ title: lesson.title });
    expect(db.prepare("SELECT title FROM search ORDER BY kind").all()).toEqual([{ title: course.title }, { title: lesson.title }]);

    db.exec("DROP TRIGGER reject_lesson");
    expect(await sync()).toMatchObject({ updated: 2, removed: 0, invalid: 0 });
    expect(db.prepare("SELECT title FROM search ORDER BY kind").all()).toEqual([{ title: "Curso revisado" }, { title: "Aula revisada" }]);
  });

  it("apagar o curso apaga aulas, outline e busca", async () => {
    await sync();
    vault.remove("cursos/sistemas/COURSE.md");
    vault.remove("cursos/sistemas/03-filas.md");
    const report = await sync();
    expect(report.removed).toBe(2);
    for (const table of ["documents", "courses", "outline_items", "lessons", "search"]) {
      expect(count(`SELECT count(*) FROM ${table}`)).toBe(0);
    }
  });

  it("aula inválida fica com valid = 0 e some da busca", async () => {
    await sync();
    vault.putRaw("cursos/sistemas/03-filas.md", "isto não é uma aula");
    const report = await sync();
    expect(report.invalid).toBe(1);
    expect(db.prepare("SELECT valid, issue FROM documents WHERE kind = 'lesson'").get()).toMatchObject({ valid: 0 });
    expect(count("SELECT count(*) FROM lessons")).toBe(0);
    expect(count("SELECT count(*) FROM search WHERE kind = 'lesson'")).toBe(0);
  });

  it("arquivar hoje para sessoes/ mantém a sessão", async () => {
    vault.putToday(sampleSession("2026-11-30"));
    await sync();
    expect(db.prepare("SELECT path, items_done FROM sessions").get()).toMatchObject({ path: "hoje.json", items_done: 1 });

    vault.remove("hoje.json");
    vault.putSession(sampleSession("2026-11-30"));
    await sync();
    expect(db.prepare("SELECT path, items_done FROM sessions").get()).toMatchObject({ path: "sessoes/2026-11-30.json", items_done: 1 });
    expect(count("SELECT count(*) FROM session_items")).toBe(1);
  });

  it("hoje.json prevalece sobre sessoes/ da mesma data", async () => {
    vault.putSession(sampleSession("2026-11-30", { source: "agent" }));
    vault.putToday(sampleSession("2026-11-30", { source: "fallback" }));
    await sync();
    expect(db.prepare("SELECT path, source FROM sessions").get()).toMatchObject({ path: "hoje.json", source: "fallback" });
  });

  it("indexa a descoberta pelo tópico e pelo texto", async () => {
    vault.putDiscovery("descobertas/2026-11-30-avaliacao-de-agentes.md", sampleDiscovery());
    await sync();
    expect(count("SELECT count(*) FROM documents WHERE kind = 'discovery' AND valid = 1")).toBe(1);
    expect(count("SELECT title FROM search WHERE kind = 'discovery'")).toBe("Avaliação de agentes");
  });

  it("a busca acha o texto dos passos, mas não as respostas deles", async () => {
    const check = {
      question: "Qual caso?",
      options: [
        { text: "Certa", correct: true },
        { text: "Errada", correct: false, repair: "consertosecreto" },
        { text: "Outra", correct: false, repair: "outro conserto" },
      ],
      why: "porquesecreto",
    };
    vault.putLesson("sistemas", sampleLesson({ steps: [{ id: "um", title: "Passo", text: "mecanismovisivel", check, secondCase: check }] }));
    await sync();
    expect(count("SELECT count(*) FROM search WHERE search MATCH 'mecanismovisivel'")).toBe(1);
    expect(count("SELECT count(*) FROM search WHERE search MATCH 'consertosecreto OR porquesecreto'")).toBe(0);
  });

  it("a busca não guarda rubrica nem resposta da checagem", async () => {
    await sync();
    expect(count("SELECT count(*) FROM search WHERE search MATCH 'SEGREDO'")).toBe(0);
  });

  it("reescreve as conclusões quando o progresso muda", async () => {
    vault.putProgress({ version: 1, lessons: { "sistemas/03-filas": { completedAt: "2026-11-30T10:00:00-03:00" } } });
    await sync();
    expect(db.prepare("SELECT course_id, lesson_id FROM completions").all()).toEqual([{ course_id: "sistemas", lesson_id: "03-filas" }]);
  });

  it("indexa avaliações e refaz a tabela quando o dia muda", async () => {
    const ref = { courseId: "sistemas", lessonId: "03-filas" };
    vault.putAssessments("2026-11-30", [
      assessment("a1", { target: "exercise", ...ref }, 85),
      assessment("a2", { target: "card", ...ref, cardId: "check" }, null),
    ]);
    await sync();
    expect(db.prepare("SELECT id, card_id, status, score FROM assessments ORDER BY id").all()).toEqual([
      { id: "a1", card_id: null, status: "corrigida", score: 85 },
      { id: "a2", card_id: "check", status: "pendente", score: null },
    ]);
    expect(count("SELECT count(*) FROM documents WHERE kind = 'assessment' AND valid = 1")).toBe(1);

    vault.putAssessments("2026-11-30", [assessment("a1", { target: "exercise", ...ref }, 85)]);
    await sync();
    expect(count("SELECT count(*) FROM assessments")).toBe(1);

    vault.remove("avaliacoes/2026-11-30.json");
    await sync();
    expect(count("SELECT count(*) FROM assessments")).toBe(0);
  });

  it("grava as arestas de conceito do plano e deixa nós só de aula de fora", async () => {
    vault.putCourse(conceptCourse());
    await sync();
    expect(db.prepare("SELECT course_id, concept_id, label, requires_id, requires_label FROM concept_requires").all()).toEqual([
      { course_id: "sistemas", concept_id: "entrega", label: "Entrega", requires_id: "fila", requires_label: "Fila" },
    ]);
  });

  it("os conceitos da aula escrita trocam os do plano e refazem as arestas", async () => {
    vault.putCourse(conceptCourse());
    await sync();
    vault.putLesson("sistemas", sampleLesson({ concepts: ["fila-simples"] }));
    await sync();
    // "fila" saiu do curso: a aresta continua apontando para ele, com o rótulo derivado do id.
    expect(db.prepare("SELECT concept_id, requires_id, requires_label FROM concept_requires").all()).toEqual([
      { concept_id: "entrega", requires_id: "fila", requires_label: "fila" },
    ]);
  });

  it("apagar o curso apaga as arestas", async () => {
    vault.putCourse(conceptCourse());
    await sync();
    vault.remove("cursos/sistemas/COURSE.md");
    vault.remove("cursos/sistemas/03-filas.md");
    await sync();
    expect(count("SELECT count(*) FROM concept_requires")).toBe(0);
  });

  it("guarda só os erros das avaliações corrigidas e refaz a tabela", async () => {
    const ref = { courseId: "sistemas", lessonId: "03-filas" };
    const withMistake = (a: Assessment, id: string, source: "opcao" | "corretor"): Assessment => ({ ...a, mistake: { id, label: `Label ${id}`, source } });
    vault.putAssessments("2026-12-01", [
      withMistake(assessment("a1", { target: "exercise", ...ref }, 40), "ref-vs-copia", "corretor"),
      assessment("a2", { target: "exercise", ...ref }, 90),
      withMistake(assessment("a3", { target: "card", ...ref, cardId: "check" }, null), "pendente", "corretor"),
    ]);
    await sync();
    expect(db.prepare("SELECT assessment_id, mistake_id, label, source, course_id, lesson_id, answered_at FROM mistakes").all()).toEqual([
      { assessment_id: "a1", mistake_id: "ref-vs-copia", label: "Label ref-vs-copia", source: "corretor", course_id: "sistemas", lesson_id: "03-filas", answered_at: "2026-11-30T09:00:00-03:00" },
    ]);

    vault.putAssessments("2026-12-01", [assessment("a2", { target: "exercise", ...ref }, 90)]);
    await sync();
    expect(count("SELECT count(*) FROM mistakes")).toBe(0);
  });

  it("indexa os cartões de revisão e permite consultar os vencidos", async () => {
    vault.putReviewState({
      version: 1,
      cards: {
        "sistemas/03-filas#check": reviewCard("2026-11-29T12:00:00.000Z"),
        "sistemas/03-filas#retry": reviewCard("2026-12-05T12:00:00.000Z"),
        "sistemas/04-outbox#check": reviewCard("2026-11-28T12:00:00.000Z", "a9"),
      },
    });
    await sync();
    const due = db.prepare("SELECT key, pending FROM review_cards WHERE due <= ? ORDER BY due").all("2026-11-30T12:00:00.000Z");
    expect(due).toEqual([
      { key: "sistemas/04-outbox#check", pending: 1 },
      { key: "sistemas/03-filas#check", pending: 0 },
    ]);
    expect(db.prepare("SELECT course_id, lesson_id, card_id, kind FROM review_cards WHERE key = 'sistemas/03-filas#retry'").get()).toEqual({
      course_id: "sistemas",
      lesson_id: "03-filas",
      card_id: "retry",
      kind: "texto",
    });

    vault.putReviewState({ version: 1, cards: {} });
    await sync();
    expect(count("SELECT count(*) FROM review_cards")).toBe(0);
  });
});
