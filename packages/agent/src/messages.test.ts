import { describe, expect, it } from "vitest";
import { tutorErrorMessage } from "./errors/classify-error.ts";
import { agentMessages, localizeAgentAction, localizeAgentError, localizeToolStepLabel } from "./messages.ts";
import { TOOL_PREFIX } from "./runtime/claude/agent-options.ts";
import { normalizeClaudeEvent } from "./runtime/claude/normalize-event.ts";
import { assistantToolUse } from "./runtime/claude/sdk-messages.test-data.ts";
import { createTutorEventMapper } from "./stream/map-runtime-event.ts";
import { describeToolStep } from "./stream/tool-steps.ts";

describe("mensagens visíveis da IA em inglês", () => {
  it("traduz os seis erros canônicos em inglês e mantém o português como padrão", () => {
    expect(agentMessages.en.errors.network).toBe("Tino could not communicate with Claude. Check that your internet connection is working and try again.");
    expect(tutorErrorMessage("auth")).toContain("claude auth login");
    expect(localizeAgentError(tutorErrorMessage("auth"), "en")).toContain("claude auth login");
    expect(localizeAgentError(tutorErrorMessage("auth"), "en")).not.toBe(tutorErrorMessage("auth"));
    for (const kind of ["limit", "auth", "network", "invalid", "timeout", "unknown"] as const) {
      expect(localizeAgentError(tutorErrorMessage(kind), "en")).not.toBe(tutorErrorMessage(kind));
      expect(localizeAgentError(tutorErrorMessage(kind), "en").length).toBeGreaterThan(20);
    }
    expect(localizeAgentError(agentMessages.pt.codexStart, "en")).toBe(agentMessages.en.codexStart);
    expect(localizeAgentError(agentMessages.pt.codexFailed, "en")).toBe(agentMessages.en.codexFailed);
    expect(localizeAgentError("texto fora do catálogo", "en")).toBe("texto fora do catálogo");
  });

  it("traduz os treze passos canônicos de ferramenta e mantém o evento do agente em português", () => {
    const lesson = { courseId: "algoritmos", lessonId: "03-filas" };
    const en = (name: string, input: unknown) => localizeToolStepLabel(describeToolStep(name, input).label, "en");
    expect(describeToolStep(`${TOOL_PREFIX}read_study_state`, {})).toEqual({ kind: "read", label: "Leu o estado do estudo" });
    expect(en(`${TOOL_PREFIX}read_study_state`, {})).toBe("Read the study state");
    expect(en(`${TOOL_PREFIX}read_lesson`, lesson)).toBe("Read the lesson");
    expect(en(`${TOOL_PREFIX}search_vault`, { text: "filas" })).toBe("Searched your notes");
    expect(en(`${TOOL_PREFIX}author_lesson`, lesson)).toBe("Wrote the lesson");
    expect(en(`${TOOL_PREFIX}author_course`, { courseId: "algoritmos" })).toBe("Created the course");
    expect(en(`${TOOL_PREFIX}discover_topics`, {})).toBe("Researched topics");
    expect(en(`${TOOL_PREFIX}save_interest`, {})).toBe("Saved the interest");
    expect(en(`${TOOL_PREFIX}update_saved`, {})).toBe("Updated a saved item");
    expect(en(`${TOOL_PREFIX}write_profile`, {})).toBe("Updated the profile");
    expect(en(`${TOOL_PREFIX}write_plan`, {})).toBe("Updated the plan");
    expect(en("WebSearch", { query: "grafos" })).toBe("Searched the web");
    expect(en("WebFetch", { url: "https://a.dev" })).toBe("Opened a page");
    expect(en("Bash", {})).toBe("Used a tool");
    expect(localizeToolStepLabel("rótulo desconhecido", "en")).toBe("rótulo desconhecido");

    const event = normalizeClaudeEvent(assistantToolUse("read_lesson", lesson, "toolu_1"))!;
    const map = createTutorEventMapper(() => new Date("2026-12-01T12:00:00Z"));
    expect(map(event)).toEqual([{ type: "step_start", id: "toolu_1", kind: "read", label: "Leu a aula", detail: "cursos/algoritmos/03-filas.md" }]);
  });

  it("traduz só os detalhes e rótulos fixos das ações, preservando o conteúdo da IA", () => {
    const base = { verb: "saved", target: "saved", label: "Filas" } as const;
    expect(localizeAgentAction({ ...base, detail: "sem assunto" }, "pt")).toEqual({ ...base, detail: "sem assunto" });
    expect(localizeAgentAction({ ...base, detail: "sem assunto" }, "en")).toEqual({ ...base, detail: "no subject" });
    expect(localizeAgentAction({ ...base, verb: "resolved", detail: "virou aula" }, "en")).toMatchObject({ label: "Filas", detail: "became a lesson" });
    expect(localizeAgentAction({ ...base, verb: "resolved", detail: "virou curso" }, "en")).toMatchObject({ label: "Filas", detail: "became a course" });
    expect(localizeAgentAction({ ...base, verb: "changed", target: "plan", label: "Plano de estudo" }, "en").label).toBe("Study plan");
    expect(localizeAgentAction({ ...base, verb: "changed", target: "profile", label: "Perfil" }, "en").label).toBe("Profile");
    expect(localizeAgentAction({ ...base, label: "Meu perfil de estudos", detail: "assunto livre" }, "en")).toEqual({ ...base, label: "Meu perfil de estudos", detail: "assunto livre" });
    // Título de conteúdo com o mesmo texto de um rótulo fixo não vira rótulo.
    expect(localizeAgentAction({ verb: "created", target: "lesson", label: "Perfil" }, "en")).toEqual({ verb: "created", target: "lesson", label: "Perfil" });
    expect(localizeAgentAction({ verb: "created", target: "course", label: "Plano de estudo" }, "en")).toEqual({ verb: "created", target: "course", label: "Plano de estudo" });
    expect(localizeAgentAction({ verb: "changed", target: "saved", label: "Plano de estudo" }, "en")).toEqual({ verb: "changed", target: "saved", label: "Plano de estudo" });
    expect(localizeAgentAction({ verb: "changed", target: "saved", label: "Perfil", detail: "sem assunto" }, "en")).toEqual({ verb: "changed", target: "saved", label: "Perfil", detail: "sem assunto" });
  });
});
