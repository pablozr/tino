import { describe, expect, it } from "vitest";
import type { ConversationEntry } from "../conversation/conversation.types.ts";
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
});
