import type { DirectionBrief, DirectionFile, DirectionOption, DirectionSource } from "./direction.types.ts";

export const briefSample = (over: Partial<DirectionBrief> = {}): DirectionBrief => ({
  work: "Programo sistemas web há cinco anos.",
  goal: "Conduzir decisões de arquitetura.",
  weighs: "Trabalho remoto.",
  weeklyMinutes: 90,
  region: null,
  clue: null,
  ...over,
});

export const sourceSample = (n: number, over: Partial<DirectionSource> = {}): DirectionSource => ({
  title: `Fonte ${n}`,
  url: `https://example.org/fonte-${n}`,
  publishedAt: "2026-11-01",
  signal: "use",
  origin: `Origem ${n}`,
  kind: "fact",
  claim: "Mostra o uso.",
  bias: null,
  ...over,
});

export const optionSample = (id: string, over: Partial<DirectionOption> = {}): DirectionOption => ({
  id,
  stance: "later",
  title: `Direção ${id}`,
  whyNow: "A procura cresceu.",
  for: ["Aproveita o que você já faz."],
  against: ["As vagas ainda são poucas."],
  have: ["Testes"],
  missing: ["Avaliação"],
  experiment: { question: "Gosto de revisar?", task: "Revise uma mudança real.", days: 10, goodSign: "Você acha um problema sozinho.", sessions: 5, deliverable: "Um parecer de uma página." },
  wouldChange: "Queda nas vagas.",
  sources: [sourceSample(1), sourceSample(2, { signal: "demand" })],
  ...over,
});

export const directionFileSample = (over: Partial<DirectionFile> = {}): DirectionFile => ({
  version: 1,
  date: "2026-12-31",
  researchedAt: "2026-12-31T12:00:00.000Z",
  brief: briefSample(),
  directions: [optionSample("avaliar-agentes", { stance: "now" }), optionSample("dados")],
  ignore: [],
  changes: [],
  previous: null,
  chosen: null,
  ...over,
});
