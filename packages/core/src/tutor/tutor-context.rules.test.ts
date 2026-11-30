import { describe, expect, it } from "vitest";
import type { ConversationEntry } from "../conversation/conversation.types.ts";
import { buildTutorContext } from "./tutor-context.rules.ts";

const entries = (n: number): ConversationEntry[] =>
  Array.from({ length: n }, (_, i) => ({ at: "2026-11-30T10:00:00.000Z", role: i % 2 === 0 ? "user" : "assistant", text: `m${i}` }));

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
});
