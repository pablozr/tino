import { describe, expect, it } from "vitest";
import { tutorErrorMessage } from "./errors/classify-error.ts";
import { agentMessages } from "./messages.ts";
import { TOOL_PREFIX } from "./runtime/claude/agent-options.ts";
import { normalizeClaudeEvent } from "./runtime/claude/normalize-event.ts";
import { assistantToolUse } from "./runtime/claude/sdk-messages.test-data.ts";
import { createTutorEventMapper } from "./stream/map-runtime-event.ts";
import { describeToolStep } from "./stream/tool-steps.ts";

describe("mensagens visíveis da IA em inglês", () => {
  it("explica os seis tipos de erro em inglês e mantém o português como padrão", () => {
    expect(agentMessages.en.errors.network).toBe("Tino could not communicate with Claude. Check that your internet connection is working and try again.");
    expect(tutorErrorMessage("auth")).toContain("claude auth login");
    expect(tutorErrorMessage("auth", "en")).toContain("claude auth login");
    expect(tutorErrorMessage("auth", "en")).not.toBe(tutorErrorMessage("auth", "pt"));
    for (const kind of ["limit", "auth", "network", "invalid", "timeout", "unknown"] as const) {
      expect(tutorErrorMessage(kind, "en")).not.toBe(tutorErrorMessage(kind));
      expect(tutorErrorMessage(kind, "en").length).toBeGreaterThan(20);
    }
    expect(agentMessages.en.codexStart).not.toBe(agentMessages.pt.codexStart);
    expect(agentMessages.en.codexFailed).not.toBe(agentMessages.pt.codexFailed);
  });

  it("traduz os treze passos de ferramenta e o idioma chega ao mapper do turno", () => {
    const lesson = { courseId: "algoritmos", lessonId: "03-filas" };
    expect(describeToolStep(`${TOOL_PREFIX}read_study_state`, {}, "en")).toEqual({ kind: "read", label: "Read the study state" });
    expect(describeToolStep(`${TOOL_PREFIX}read_lesson`, lesson, "en")).toMatchObject({ label: "Read the lesson", detail: "cursos/algoritmos/03-filas.md" });
    expect(describeToolStep(`${TOOL_PREFIX}search_vault`, { text: "filas" }, "en")).toMatchObject({ label: "Searched your notes" });
    expect(describeToolStep(`${TOOL_PREFIX}author_lesson`, lesson, "en")).toMatchObject({ label: "Wrote the lesson" });
    expect(describeToolStep(`${TOOL_PREFIX}author_course`, { courseId: "algoritmos" }, "en")).toMatchObject({ label: "Created the course" });
    expect(describeToolStep(`${TOOL_PREFIX}discover_topics`, {}, "en")).toMatchObject({ label: "Researched topics" });
    expect(describeToolStep(`${TOOL_PREFIX}save_interest`, {}, "en")).toMatchObject({ label: "Saved the interest" });
    expect(describeToolStep(`${TOOL_PREFIX}update_saved`, {}, "en")).toMatchObject({ label: "Updated a saved item" });
    expect(describeToolStep(`${TOOL_PREFIX}write_profile`, {}, "en")).toMatchObject({ label: "Updated the profile" });
    expect(describeToolStep(`${TOOL_PREFIX}write_plan`, {}, "en")).toMatchObject({ label: "Updated the plan" });
    expect(describeToolStep("WebSearch", { query: "grafos" }, "en")).toMatchObject({ label: "Searched the web" });
    expect(describeToolStep("WebFetch", { url: "https://a.dev" }, "en")).toMatchObject({ label: "Opened a page" });
    expect(describeToolStep("Bash", {}, "en")).toEqual({ kind: "other", label: "Used a tool" });

    const event = normalizeClaudeEvent(assistantToolUse("read_lesson", lesson, "toolu_1"))!;
    const map = createTutorEventMapper(() => new Date("2026-12-01T12:00:00Z"), "en");
    expect(map(event)).toEqual([{ type: "step_start", id: "toolu_1", kind: "read", label: "Read the lesson", detail: "cursos/algoritmos/03-filas.md" }]);
  });
});
