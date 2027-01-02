import { describe, expect, it } from "vitest";
import type { ConversationEntry } from "../conversation/conversation.types.ts";
import type { CourseSummary } from "../course/course.types.ts";
import { directionFileSample, optionSample } from "../direction/direction.test-data.ts";
import type { SavedItem } from "../saved/saved.types.ts";
import { buildTutorContext } from "./tutor-context.rules.ts";

const entries = (n: number): ConversationEntry[] =>
  Array.from({ length: n }, (_, i) => ({ at: "2026-11-30T10:00:00.000Z", role: i % 2 === 0 ? "user" : "assistant", text: `m${i}` }));

const saved = (id: string, day: number, status: SavedItem["status"] = "open"): SavedItem => ({
  id,
  kind: "note",
  url: null,
  title: id,
  savedAt: `2026-11-${String(day).padStart(2, "0")}T10:00:00.000Z`,
  courseId: null,
  status,
  resolvedAt: status === "open" ? null : "2026-11-30T10:00:00.000Z",
  ref: null,
});

describe("buildTutorContext", () => {
  it("entra em modo entrevista sem perfil e normal com perfil", () => {
    expect(buildTutorContext({ profileExists: false, recent: [] }).mode).toBe("interview");
    expect(buildTutorContext({ profileExists: true, recent: [] }).mode).toBe("normal");
  });

  it("mantém só as últimas 12 entradas por padrão e respeita limit", () => {
    const recent = entries(20);
    expect(buildTutorContext({ profileExists: true, recent }).recent).toEqual(recent.slice(8));
    expect(buildTutorContext({ profileExists: true, recent, limit: 3 }).recent).toEqual(recent.slice(17));
    expect(buildTutorContext({ profileExists: true, recent, limit: 0 }).recent).toEqual([]);
    expect(buildTutorContext({ profileExists: true, recent: entries(2) }).recent).toHaveLength(2);
  });

  it("resume o histórico acima de 24 entradas e mantém as seis últimas inteiras", () => {
    const history = entries(25);
    history[0]!.text = `Quero estudar filas. ${"🙂".repeat(150)}`;
    history[17]!.error = { kind: "unknown", message: "interrompido" };
    const atLimit = buildTutorContext({ profileExists: true, recent: history.slice(0, 24) });
    expect(atLimit.historySummary).toBeUndefined();
    expect(atLimit.recent).toEqual(history.slice(12, 24));

    const compact = buildTutorContext({ profileExists: true, recent: history });
    expect(compact.recent).toEqual(history.slice(-6));
    expect(compact.historySummary?.slice(1).map(({ text }) => text)).toEqual(["m15", "m16", "m18"]);
    const first = compact.historySummary?.[0]?.text ?? "";
    expect(first.startsWith("Quero estudar filas.")).toBe(true);
    expect(first.endsWith("…")).toBe(true);
    expect(Array.from(first)).toHaveLength(140);
    expect(buildTutorContext({ profileExists: true, recent: history, limit: 0 }).historySummary).toBeUndefined();
  });

  it("leva o fim do último dia enquanto a conversa de hoje é curta", () => {
    const old = entries(9);
    old[7]!.error = { kind: "unknown", message: "interrompido" };
    old[8]!.text = `${"x".repeat(600)} combinado: diga bora`;
    const previousDay = { date: "2026-11-29", entries: old };
    const carried = buildTutorContext({ profileExists: true, recent: entries(5), previousDay }).previousDay;
    expect(carried?.date).toBe("2026-11-29");
    expect(carried?.entries.slice(0, 5).map(({ text }) => text)).toEqual(["m2", "m3", "m4", "m5", "m6"]);
    expect(carried?.entries).toHaveLength(6);
    expect(Array.from(carried?.entries[5]?.text ?? "")).toHaveLength(500);
    expect(carried?.entries[5]?.text).toMatch(/^…x.*combinado: diga bora$/);

    expect("previousDay" in buildTutorContext({ profileExists: true, recent: entries(6), previousDay })).toBe(false);
    expect("previousDay" in buildTutorContext({ profileExists: true, recent: [], previousDay: null })).toBe(false);
  });

  it("inclui a aula só quando ela vem", () => {
    const lesson = { ref: { courseId: "alfa", lessonId: "01-a" }, title: "Aula A", objective: "Entender A." };
    expect(buildTutorContext({ profileExists: true, lesson, recent: [] }).lesson).toEqual(lesson);
    expect("lesson" in buildTutorContext({ profileExists: true, recent: [] })).toBe(false);
  });

  it("põe em foco só um guardado aberto e não o repete na lista", () => {
    const items = [saved("2026-11-10-a", 10), saved("2026-11-11-b", 11), saved("2026-11-12-c", 12, "discarded")];
    const context = buildTutorContext({ profileExists: true, recent: [], saved: items, savedId: "2026-11-10-a" });
    expect(context.savedFocus?.id).toBe("2026-11-10-a");
    expect(context.savedOpen?.map((i) => i.id)).toEqual(["2026-11-11-b"]);
    expect("savedFocus" in buildTutorContext({ profileExists: true, recent: [], saved: items, savedId: "2026-11-12-c" })).toBe(false);
    expect("savedFocus" in buildTutorContext({ profileExists: true, recent: [], saved: items })).toBe(false);
  });

  it("monta o estudo com aulas concluídas e planejadas", () => {
    const course = {
      id: "alfa",
      title: "Alfa",
      goal: "Aprender alfa.",
      lessons: [
        { id: "01-a", title: "Aula A", summary: "s", minutes: 10, hasCheck: false, written: true as const },
        { id: "02-b", title: "Aula B", summary: "s", minutes: 10, hasCheck: false, written: true as const },
      ],
      planned: [{ id: "03-c", title: "Aula C" }],
      total: 3,
    };
    const progress = { version: 1 as const, lessons: { "alfa/01-a": { completedAt: "2026-11-30T10:00:00.000Z" } } };
    expect(buildTutorContext({ profileExists: true, recent: [], study: { course, progress } }).study).toEqual({
      courseId: "alfa",
      title: "Alfa",
      goal: "Aprender alfa.",
      lessons: [
        { id: "01-a", title: "Aula A", done: true },
        { id: "02-b", title: "Aula B", done: false },
      ],
      planned: [{ id: "03-c", title: "Aula C" }],
    });
  });

  it("sem estudo não há a chave", () => {
    expect("study" in buildTutorContext({ profileExists: true, recent: [] })).toBe(false);
  });

  it("lista os abertos do mais novo ao mais antigo, no máximo 8", () => {
    const items = Array.from({ length: 10 }, (_, i) => saved(`2026-11-${String(i + 1).padStart(2, "0")}-x`, i + 1));
    const context = buildTutorContext({ profileExists: true, recent: [], saved: items });
    expect(context.savedOpen).toHaveLength(8);
    expect(context.savedOpen?.[0]?.id).toBe("2026-11-10-x");
    expect(context.savedOpen?.[7]?.id).toBe("2026-11-03-x");
    expect("savedOpen" in buildTutorContext({ profileExists: true, recent: [] })).toBe(false);
  });

  const chosen = { directionId: "avaliar-agentes", at: "2026-12-31T12:00:00.000Z", courseId: "avaliar-agentes-1" };
  const record = { ...directionFileSample({ chosen, brief: { work: "Programo.", goal: "Decidir.", weighs: "Remoto.", weeklyMinutes: 90, region: "Recife", clue: "post colado" } }), name: "2026-12-31-avaliar" };

  it("com direção escolhida não refaz a entrevista e leva o que já foi respondido, sem região nem pista", () => {
    const context = buildTutorContext({ profileExists: false, recent: [], direction: { record, today: "2027-01-05" } });
    const { question, task, goodSign } = optionSample("avaliar-agentes").experiment;
    expect(context.mode).toBe("normal");
    expect(context.direction).toEqual({
      title: "Direção avaliar-agentes",
      work: "Programo.",
      goal: "Decidir.",
      weighs: "Remoto.",
      weeklyMinutes: 90,
      trial: { question, task, goodSign, endsOn: "2027-01-09", state: "running" },
    });
  });

  it("diz em que pé está o teste: no prazo, terminado ou já decidido", () => {
    const state = (today: string, over = {}) =>
      buildTutorContext({ profileExists: true, recent: [], direction: { record: { ...record, chosen: { ...chosen, ...over } }, today } }).direction?.trial.state;
    expect(state("2027-01-09")).toBe("running");
    expect(state("2027-01-10")).toBe("ended");
    expect(state("2027-01-10", { closed: { at: "2027-01-10T12:00:00.000Z", outcome: "adjust" } })).toBe("adjust");
  });

  it("pesquisa sem escolha não conta como direção; o curso em foco entra só como resumo", () => {
    const course = { id: "sd", title: "Sistemas", lessons: [{ id: "01-a" }], planned: [], total: 3 } as unknown as CourseSummary;
    const context = buildTutorContext({
      profileExists: false,
      recent: [],
      direction: { record: { ...record, chosen: null }, today: "2027-01-05" },
      current: { course, progress: { version: 1, lessons: { "sd/01-a": { completedAt: "2026-12-30T10:00:00.000Z" } } } },
    });
    expect(context.mode).toBe("interview");
    expect("direction" in context).toBe(false);
    expect(context.current).toEqual({ courseId: "sd", title: "Sistemas", done: 1, total: 3 });
  });
});
