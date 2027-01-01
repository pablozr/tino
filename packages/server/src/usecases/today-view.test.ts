import { rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeIndex } from "../testing/fake-index.ts";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createEnsureToday } from "./ensure-today.ts";
import { buildTodayView } from "./today-view.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);

describe("buildTodayView", () => {
  it("monta o andamento com o histórico do índice", async () => {
    const { vault } = await vaults.make();
    const listCourses = vi.spyOn(vault, "listCourses");
    const index = createFakeIndex([
      { date: "2026-11-29", source: "agent", itemsTotal: 2, itemsDone: 2, minutesPlanned: 13, minutesDone: 13 },
      { date: "2026-11-28", source: "agent", itemsTotal: 2, itemsDone: 0, minutesPlanned: 13, minutesDone: 0 },
    ]);
    const view = await buildTodayView({ vault, index, now });

    expect(view.session).toBeNull();
    expect(view.needsInterview).toBe(false);
    expect(view.andamento.course).toEqual({ id: "exemplo", title: "Curso de exemplo", done: 1, total: 3 });
    expect(view.andamento.last14).toHaveLength(14);
    expect(view.andamento.last14[12]).toBe(true);
    expect(view.andamento.last14[11]).toBe(false);
    expect(view.andamento.sessions14).toBe(1);
    expect(listCourses).toHaveBeenCalledExactlyOnceWith("exemplo");
  });

  it("conta o dia de hoje pelo arquivo, mesmo com o índice atrasado", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({}), now, log: () => {}, serialize: createSerialQueue() }).ensure();
    const session = (await vault.readToday())!;
    await vault.writeToday({ ...session, items: session.items.map((i, n) => (n === 0 ? { ...i, status: "done" as const } : i)) });

    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(view.andamento.last14[13]).toBe(true);
    expect(view.session?.items).toHaveLength(2);
  });

  it("não devolve a sessão de outro dia que ainda não foi arquivada", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({}), now, log: () => {}, serialize: createSerialQueue() }).ensure();

    const tomorrow = () => new Date(2026, 11, 1, 8, 0, 0);
    const view = await buildTodayView({ vault, index: createFakeIndex(), now: tomorrow });
    expect(view.session).toBeNull();
  });

  it("com a sessão de hoje montada, a próxima revisão dos cartões novos fica para amanhã", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({}), now, log: () => {}, serialize: createSerialQueue() }).ensure();
    const cards = Object.keys((await vault.readReviewState()).cards).length;

    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(cards).toBeGreaterThan(0);
    expect(view.nextReview).toEqual({ date: "2026-12-01", cards });
  });

  it("não mostra próximo passo da trilha quando o curso não tem conceitos", async () => {
    const { vault } = await vaults.make();
    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(view.andamento.trail).toBeNull();
  });

  it("mostra o primeiro nó liberado da trilha do curso atual (as aulas escritas repetem o conceito, então o nó é a própria aula)", async () => {
    const { vault } = await vaults.make();
    const course = await vault.readCourse("exemplo");
    if (!course.ok) throw new Error("fixture sem curso");
    await vault.writeCourse({
      ...course.value,
      outline: course.value.outline.map((item, n) => ({ ...item, concepts: [{ id: `conceito-${n + 1}`, label: `Conceito ${n + 1}`, ...(n > 0 ? { requires: [`conceito-${n}`] } : {}) }] })),
    });
    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(view.andamento.trail).toEqual({ courseId: "exemplo", courseTitle: "Curso de exemplo", label: "Segunda" });
  });

  describe("próximo passo", () => {
    it("sem sessão montada, aponta a aula escrita do foco e depois a só planejada", async () => {
      const { vault } = await vaults.make();
      const { nextStep } = await buildTodayView({ vault, index: createFakeIndex(), now });
      expect(nextStep?.now).toMatchObject({ kind: "start_lesson", lessonRef: { courseId: "exemplo", lessonId: "02-segunda" }, courseTitle: "Curso de exemplo", reason: { code: "next_lesson", done: 1, total: 3 } });
      expect(nextStep?.then).toMatchObject({ kind: "prepare_lesson", lessonRef: { courseId: "exemplo", lessonId: "03-terceira" } });
    });

    it("com a sessão montada, os cartões vencidos vêm antes da aula", async () => {
      const { vault } = await vaults.make();
      await createEnsureToday({ vault, tutor: createScriptedTutor({}), now, log: () => {}, serialize: createSerialQueue() }).ensure();
      const { nextStep } = await buildTodayView({ vault, index: createFakeIndex(), now });
      expect(nextStep?.now).toMatchObject({ kind: "review", lessons: [{ lessonRef: { courseId: "exemplo", lessonId: "01-primeira" } }], reason: { code: "cards_due" } });
      expect(nextStep?.then?.kind).toBe("start_lesson");
    });

    it("sem plano ou com o foco arquivado, pede para escolher o rumo", async () => {
      const { vault, root } = await vaults.make();
      await vault.writeStudies({ version: 1, archived: ["exemplo"] });
      const choose = { now: { kind: "choose_direction", minutes: null, reason: { code: "no_focus" } }, then: null };
      expect((await buildTodayView({ vault, index: createFakeIndex(), now })).nextStep).toEqual(choose);
      await vault.writeStudies({ version: 1, archived: [] });
      await rm(join(root, "plano.md"));
      expect((await buildTodayView({ vault, index: createFakeIndex(), now })).nextStep).toEqual(choose);
    });
  });
});
