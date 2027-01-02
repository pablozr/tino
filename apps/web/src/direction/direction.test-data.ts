import type { DirectionView, DirectionsResponse, TrialClosing, TrialOutcome } from "@tino/core";

type Option = DirectionView["directions"][number];

export const source = (n: number, over: Partial<Option["sources"][number]> = {}): Option["sources"][number] => ({
  title: `Relatório ${n} sobre o trabalho`,
  url: `https://example.org/fonte-${n}`,
  publishedAt: "2026-11-01",
  signal: "use",
  origin: `Origem ${n}`,
  kind: "fact",
  claim: "Mostra que o uso cresceu entre as equipes.",
  bias: null,
  ...over,
});

export const option = (id: string, title: string, over: Partial<Option> = {}): Option => ({
  id,
  stance: "later",
  title,
  whyNow: "A procura por isso cresceu nas vagas deste ano.",
  for: ["Aproveita o que você já faz."],
  against: ["As vagas ainda são poucas."],
  have: ["Testes de software"],
  missing: ["Critérios de avaliação"],
  experiment: { question: "Gosto de revisar o trabalho dos outros?", task: "Revise uma mudança real do seu trabalho.", days: 10, goodSign: "Você acha um problema sozinho.", sessions: 5, deliverable: "Um parecer de uma página." },
  wouldChange: "Uma queda nas vagas.",
  sources: [source(1), source(2, { publishedAt: null, kind: "opinion", bias: "Vende cursos do assunto." })],
  ...over,
});

export const view = (over: Partial<DirectionView> = {}): DirectionView => ({
  version: 1,
  name: "2026-12-10-avaliar",
  date: "2026-12-10",
  researchedAt: "2026-12-10T12:00:00.000Z",
  brief: { work: "Programo sistemas há cinco anos.", goal: "Decidir arquitetura.", weighs: "Trabalho remoto.", weeklyMinutes: 90, region: null, clue: null },
  directions: [option("avaliar", "Avaliar o trabalho de agentes", { stance: "now" }), option("dados", "Arquitetura de dados"), option("moda", "Ferramenta da moda")],
  ignore: [{ title: "Trocar de linguagem", why: "Nada indica que isso pese mais do que o que você já sabe.", url: "https://example.org/linguagem" }],
  changes: [],
  previous: null,
  chosen: null,
  revision: "r1",
  strengths: { avaliar: "trial", dados: "weak_trial", moda: "watch" },
  trialEnd: null,
  steps: null,
  ...over,
});

export const chosenView = (over: Partial<DirectionView> = {}): DirectionView =>
  view({
    chosen: { directionId: "avaliar", at: "2026-12-11T12:00:00.000Z", courseId: "avaliar-2026-12-10" },
    trialEnd: "2026-12-20",
    steps: { course: true, focus: true, firstLesson: null },
    ...over,
  });

export const trialClosing = (over: Partial<TrialClosing> = {}): TrialClosing => ({ name: "2026-12-10-avaliar", revision: "r1", title: "Avaliar o trabalho de agentes", question: "Gosto de revisar o trabalho dos outros?", goodSign: "Você acha um problema sozinho.", endedOn: "2026-12-20", studied: 3, lessons: 2, total: 5, ...over });

/** O teste que já foi fechado, com a decisão da pessoa. */
export const closedView = (outcome: TrialOutcome): DirectionView => {
  const open = chosenView();
  return { ...open, chosen: { ...open.chosen!, closed: { at: "2026-12-21T12:00:00.000Z", outcome } } };
};

export const directionsWith = (over: Partial<DirectionsResponse> = {}): DirectionsResponse => ({
  latest: null,
  current: null,
  issues: [],
  profile: null,
  weeklyMinutes: null,
  suggestedDays: [],
  ...over,
});
