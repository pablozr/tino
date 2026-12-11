import { describe, expect, it } from "vitest";
import { tutorEventSchema } from "../tutor/tutor.schema.ts";
import { conversationEntrySchema } from "./conversation.schema.ts";

const base = { at: "2026-12-01T10:00:00-03:00", role: "assistant", text: "Oi" } as const;

describe("conversationEntrySchema", () => {
  it("aceita entrada antiga sem activity", () => {
    expect(conversationEntrySchema.parse(base)).toEqual(base);
  });

  it("faz roundtrip da atividade do turno", () => {
    const entry = {
      ...base,
      activity: {
        ms: 4200,
        steps: [
          { kind: "read", label: "Leu a aula", detail: "cursos/x/01-a.md", ok: true, ms: 12 },
          { kind: "other", label: "Usou uma ferramenta", ok: false, ms: 0 },
        ],
      },
    };
    expect(conversationEntrySchema.parse(JSON.parse(JSON.stringify(entry)))).toEqual(entry);
  });

  it("motor da resposta é opcional: entrada antiga sem o campo segue válida e o campo faz roundtrip (card 207)", () => {
    expect(conversationEntrySchema.parse(base)).not.toHaveProperty("engine");
    const entry = { ...base, engine: "codex" };
    expect(conversationEntrySchema.parse(JSON.parse(JSON.stringify(entry)))).toEqual(entry);
    expect(conversationEntrySchema.safeParse({ ...base, engine: "" }).success).toBe(false);
  });

  it("recusa passo sem rótulo ou com duração negativa", () => {
    expect(conversationEntrySchema.safeParse({ ...base, activity: { ms: 1, steps: [{ kind: "read", label: "", ok: true, ms: 1 }] } }).success).toBe(false);
    expect(conversationEntrySchema.safeParse({ ...base, activity: { ms: -1, steps: [] } }).success).toBe(false);
  });
});

describe("tutorEventSchema", () => {
  it("aceita os eventos de atividade ao vivo", () => {
    for (const event of [
      { type: "text_delta", text: "Ol" },
      { type: "thinking", text: "Pensando" },
      { type: "step_start", id: "t1", kind: "read", label: "Leu a aula", detail: "cursos/x/01-a.md" },
      { type: "step_end", id: "t1", ok: true, ms: 30 },
    ])
      expect(tutorEventSchema.parse(event)).toEqual(event);
  });

  it("recusa passo sem id", () => {
    expect(tutorEventSchema.safeParse({ type: "step_end", id: "", ok: true, ms: 1 }).success).toBe(false);
  });
});
