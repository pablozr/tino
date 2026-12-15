import type { Language, TutorEvent } from "@tino/core";
import type { RuntimeEvent } from "../runtime/model-runtime.ts";
import { describeToolStep } from "./tool-steps.ts";

/** Um mapper por turno. Os eventos de ação e status continuam saindo do despacho de ferramentas. */
export function createTutorEventMapper(now: () => Date, language: Language = "pt"): (event: RuntimeEvent) => TutorEvent[] {
  const started = new Map<string, number>();
  return (event) => {
    if (event.kind === "text-delta" && event.text !== "") return [{ type: "text_delta", text: event.text }];
    if (event.kind === "thinking-delta" && event.text.trim() !== "") return [{ type: "thinking", text: event.text }];
    if (event.kind === "assistant" && event.topLevel) {
      return event.blocks.flatMap((block): TutorEvent[] => {
        if (block.kind === "text") return block.text.trim() !== "" ? [{ type: "text", text: block.text }] : [];
        started.set(block.id, now().getTime());
        return [{ type: "step_start", id: block.id, ...describeToolStep(block.name, block.input, language) }];
      });
    }
    if (event.kind === "tool-results" && event.topLevel) {
      return event.results.flatMap((result): TutorEvent[] => {
        const start = started.get(result.id);
        if (start === undefined) return [];
        started.delete(result.id);
        return [{ type: "step_end", id: result.id, ok: result.ok, ms: Math.max(0, now().getTime() - start) }];
      });
    }
    return [];
  };
}
