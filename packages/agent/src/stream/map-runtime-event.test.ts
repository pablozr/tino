import { describe, expect, it } from "vitest";
import { assistantText, assistantToolUse, resultMessage, streamTextDelta, streamThinkingDelta, toolResultMessage } from "../runtime/claude/sdk-messages.test-data.ts";
import { normalizeClaudeEvent } from "../runtime/claude/normalize-event.ts";
import { createTutorEventMapper } from "./map-runtime-event.ts";

function setup() {
  const clock = { ms: Date.parse("2026-12-01T12:00:00Z") };
  const map = createTutorEventMapper(() => new Date(clock.ms));
  return { clock, map: (message: Parameters<typeof normalizeClaudeEvent>[0]) => {
    const event = normalizeClaudeEvent(message);
    return event ? map(event) : [];
  } };
}

describe("Claude stream through createTutorEventMapper", () => {
  it("emite texto do assistente e ignora o resultado", () => {
    const { map } = setup();
    expect(map(assistantText("Olá!"))).toEqual([{ type: "text", text: "Olá!" }]);
    expect(map(assistantText("  "))).toEqual([]);
    expect(map(resultMessage())).toEqual([]);
  });

  it("emite deltas de texto e de pensamento, e ignora pensamento vazio", () => {
    const { map } = setup();
    expect(map(streamTextDelta("Ol"))).toEqual([{ type: "text_delta", text: "Ol" }]);
    expect(map(streamTextDelta(""))).toEqual([]);
    expect(map(streamThinkingDelta("Vou ler a aula"))).toEqual([{ type: "thinking", text: "Vou ler a aula" }]);
    expect(map(streamThinkingDelta("  \n"))).toEqual([]);
  });

  it("ignora mensagens de subagentes", () => {
    const { map } = setup();
    expect(map({ ...streamTextDelta("x"), parent_tool_use_id: "toolu_9" } as never)).toEqual([]);
    expect(map({ ...assistantText("x"), parent_tool_use_id: "toolu_9" } as never)).toEqual([]);
  });

  it("marca início e fim da ferramenta com a duração", () => {
    const { map, clock } = setup();
    expect(map(assistantToolUse("read_lesson", { courseId: "algoritmos", lessonId: "03-filas" }, "toolu_1"))).toEqual([
      { type: "step_start", id: "toolu_1", kind: "read", label: "Leu a aula", detail: "cursos/algoritmos/03-filas.md" },
    ]);
    clock.ms += 1200;
    expect(map(toolResultMessage("toolu_1", "ok"))).toEqual([{ type: "step_end", id: "toolu_1", ok: true, ms: 1200 }]);
    expect(map(toolResultMessage("toolu_1", "ok"))).toEqual([]);
  });

  it("resultado com erro vira ok: false", () => {
    const { map } = setup();
    map(assistantToolUse("write_plan", {}, "toolu_2"));
    expect(map(toolResultMessage("toolu_2", "falhou", true))).toEqual([{ type: "step_end", id: "toolu_2", ok: false, ms: 0 }]);
  });
});
