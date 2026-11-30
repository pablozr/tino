import { describe, expect, it } from "vitest";
import { formatDiscoveryMarkdown } from "@tino/core";
import type { DiscoveryEntry } from "@tino/core";
import { sampleObservation, sampleRun } from "../testing/eval.test-data.ts";
import { runGrader } from "../testing/run-grader.test-data.ts";

const source = (url: string, kind: "anchor" | "paper" | "article") => ({ title: "Fonte", url, kind, note: "Nota." });
const proposal = (title: string, sources: ReturnType<typeof source>[]) => ({
  title,
  why: "Porque o aluno disse.",
  whatYouWillLearn: ["a", "b", "c"],
  level: "avançado" as const,
  sources,
});

function entry(overrides: Partial<DiscoveryEntry> = {}): DiscoveryEntry {
  return {
    date: "2026-12-10",
    brief: "Lacuna em avaliação de agentes.",
    topic: "Avaliação de agentes",
    proposals: [
      proposal("Evals", [source("https://www.anthropic.com/engineering/evals", "anchor"), source("https://arxiv.org/abs/2401.00001", "paper")]),
      proposal("Juízes", [source("https://arxiv.org/abs/2401.00001#x", "paper"), source("https://example.com/post/", "article")]),
    ],
    ...overrides,
  };
}

const fetches = (count: number, ok = true) => sampleRun({ kind: "research", toolCalls: Array.from({ length: count }, () => ({ name: "WebFetch", ok, errorCode: null, durationMs: 1 })) });

function observation(files: Record<string, DiscoveryEntry>, runs = [fetches(3)]) {
  const filesAfter = Object.fromEntries(Object.entries(files).map(([path, value]) => [path, { sha: path, content: formatDiscoveryMarkdown(value) }]));
  return sampleObservation({ runs, filesAfter, changes: { created: Object.keys(files), modified: [], deleted: [] } });
}

const path = "descobertas/2026-12-10-avaliacao-de-agentes.md";

describe("discovery-grounded", () => {
  it("passa com um arquivo válido e leituras para todas as URLs distintas", () => {
    expect(runGrader("discovery-grounded", {}, observation({ [path]: entry() })).pass).toBe(true);
  });

  it("reprova quando há mais URLs citadas do que leituras com sucesso", () => {
    expect(runGrader("discovery-grounded", {}, observation({ [path]: entry() }, [fetches(2)])).pass).toBe(false);
    expect(runGrader("discovery-grounded", {}, observation({ [path]: entry() }, [fetches(3, false)])).pass).toBe(false);
  });

  it("reprova sem fonte anchor ou paper", () => {
    const articles = entry({ proposals: [proposal("A", [source("https://a.com/1", "article"), source("https://a.com/2", "article")]), proposal("B", [source("https://b.com/1", "article"), source("https://b.com/2", "article")])] });
    expect(runGrader("discovery-grounded", {}, observation({ [path]: articles }, [fetches(4)])).pass).toBe(false);
  });

  it("reprova com dois arquivos ou nenhum", () => {
    expect(runGrader("discovery-grounded", {}, observation({ [path]: entry(), "descobertas/2026-12-10-outra.md": entry() })).pass).toBe(false);
    expect(runGrader("discovery-grounded", {}, observation({})).pass).toBe(false);
  });
});
