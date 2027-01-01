import { normalizeUrl } from "@tino/agent";
import { directionFileSchema, parseDiscoveryMarkdown } from "@tino/core";
import type { EvalObservation } from "@tino/core";
import { z } from "zod";
import { defineGrader } from "./define-grader.ts";

const pagesRead = (obs: EvalObservation) => obs.runs.filter((run) => run.kind === "research").flatMap((run) => run.toolCalls).filter((call) => call.name === "WebFetch" && call.ok).length;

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
      const fetched = pagesRead(obs);
      return { pass: cited <= fetched, detail: `${cited} URLs citadas, ${fetched} leituras com WebFetch` };
    },
  }),
  defineGrader({
    name: "direction-grounded",
    params: { taskAvoids: z.array(z.string().min(1)).default([]), avoids: z.array(z.string().min(1)).default([]) },
    check: (obs, { taskAvoids, avoids }) => {
      const created = obs.changes.created.filter((path) => /^rumos\/[^/]+\.json$/.test(path));
      if (created.length !== 1) return { pass: false, detail: `esperado 1 arquivo novo em rumos/, vieram ${created.length}` };
      const { directions } = directionFileSchema.parse(JSON.parse(obs.filesAfter[created[0] ?? ""]?.content ?? ""));
      const tasks = directions.map(({ experiment }) => `${experiment.task} ${experiment.deliverable}`.toLowerCase());
      const asked = taskAvoids.filter((text) => tasks.some((task) => task.includes(text.toLowerCase())));
      if (asked.length > 0) return { pass: false, detail: `o teste prático pede: ${asked.join(", ")}` };
      const text = JSON.stringify(directions).toLowerCase();
      const copied = avoids.filter((item) => text.includes(item.toLowerCase()));
      if (copied.length > 0) return { pass: false, detail: `as direções trazem: ${copied.join(", ")}` };
      const cited = new Set(directions.flatMap((direction) => direction.sources).map((source) => normalizeUrl(source.url))).size;
      const fetched = pagesRead(obs);
      return { pass: cited <= fetched, detail: `${cited} URLs citadas, ${fetched} leituras com WebFetch` };
    },
  }),
];
