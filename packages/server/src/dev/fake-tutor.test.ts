import { courseSchema } from "@tino/core";
import { afterEach, describe, expect, it } from "vitest";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createFakeTutor } from "./fake-tutor.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

describe("createFakeTutor", () => {
  it("emite pensamento, passos, deltas e um texto final com os blocos ricos", async () => {
    const { vault } = await vaults.make();
    const events = [];
    const context = { mode: "normal" as const, recent: [] };
    for await (const ev of createFakeTutor({ vault, serialize: createSerialQueue(), delayMs: 0 }).chat({ message: "oi", context, signal: new AbortController().signal })) events.push(ev);

    const types = events.map((e) => e.type);
    expect(types[0]).toBe("status");
    expect(types).toContain("thinking");
    expect(types.filter((t) => t === "step_start")).toHaveLength(2);
    expect(types.filter((t) => t === "step_end")).toHaveLength(2);
    expect(types).toContain("action");
    expect(types.filter((t) => t === "text")).toHaveLength(1);
    const text = events.flatMap((e) => (e.type === "text" ? [e.text] : []))[0] ?? "";
    expect(text.startsWith("Modo de teste.")).toBe(true);
    expect(text).toContain("| --- |");
    expect(text).toContain("\n> ");
    expect(text).toContain("```mermaid\ngraph LR; A-->B");
    expect(text).toContain("```svg");
    expect(events.filter((e) => e.type === "text_delta").map((e) => e.text).join("")).toBe(text);
  });

  it("monta a sessão só com a próxima aula pendente", async () => {
    const { vault } = await vaults.make();
    const result = await createFakeTutor({ vault, serialize: createSerialQueue(), delayMs: 0 }).generateSession({ date: "2026-11-30", dailyMinutes: 25, signal: new AbortController().signal });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.items.map((i) => [i.kind, i.lessonRef.lessonId])).toEqual([["lesson", "02-segunda"]]);
  });

  it("monta o mapa dos itens sem conceitos, encadeando cada item ao anterior", async () => {
    const { vault } = await vaults.make();
    const course = await vault.readCourse("exemplo");
    if (!course.ok) throw new Error(course.error.message);
    const result = await createFakeTutor({ vault, serialize: createSerialQueue(), delayMs: 0 }).buildConceptMap({ course: course.value, lessons: new Map(), signal: new AbortController().signal });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(courseSchema.safeParse(result.value).success).toBe(true);
    expect(result.value.outline.map((o) => o.concepts)).toEqual([
      [{ id: "01-primeira", label: "Primeira" }],
      [{ id: "02-segunda", label: "Segunda", requires: ["01-primeira"] }],
      [{ id: "03-terceira", label: "Terceira", requires: ["02-segunda"] }],
    ]);
  });

  it("prepara uma aula de teste válida, que entra no curso, e para sem gravar se o pedido for interrompido", async () => {
    const { vault } = await vaults.make();
    const tutor = createFakeTutor({ vault, serialize: createSerialQueue(), delayMs: 0 });
    const input = { courseId: "exemplo", lessonId: "03-terceira", brief: "Terceira" };

    const abort = new AbortController();
    abort.abort();
    expect((await tutor.prepareLesson({ ...input, signal: abort.signal })).ok).toBe(false);
    expect((await vault.readLesson(input)).ok).toBe(false);

    expect(await tutor.prepareLesson({ ...input, signal: new AbortController().signal })).toEqual({ ok: true, value: null });
    expect(await vault.readLesson(input)).toMatchObject({ ok: true, value: { title: "Terceira" } });
    expect((await vault.listCourses("exemplo")).courses[0]?.planned).toEqual([]);
  });
});
