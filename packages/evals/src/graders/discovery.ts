import { normalizeUrl } from "@tino/agent";
import { parseDiscoveryMarkdown } from "@tino/core";
import { defineGrader } from "./define-grader.ts";

export const discoveryGraders = [
  defineGrader({
    name: "discovery-grounded",
    params: {},
    check: (obs) => {
      const created = obs.changes.created.filter((path) => /^descobertas\/[^/]+\.md$/.test(path));
      if (created.length !== 1) return { pass: false, detail: `esperado 1 arquivo novo em descobertas/, vieram ${created.length}` };
      const path = created[0] ?? "";
      const parsed = parseDiscoveryMarkdown(obs.filesAfter[path]?.content ?? "");
      if (!parsed.ok) return { pass: false, detail: `${path}: ${parsed.error.message}` };
      const sources = parsed.value.proposals.flatMap((proposal) => proposal.sources);
      if (!sources.some((source) => source.kind === "anchor" || source.kind === "paper")) return { pass: false, detail: "nenhuma fonte anchor ou paper" };
      const cited = new Set(sources.map((source) => normalizeUrl(source.url))).size;
      const fetched = obs.runs.filter((run) => run.kind === "research").flatMap((run) => run.toolCalls).filter((call) => call.name === "WebFetch" && call.ok).length;
      return { pass: cited <= fetched, detail: `${cited} URLs citadas, ${fetched} leituras com WebFetch` };
    },
  }),
];
