import { z } from "zod";
import { calledTools } from "./called-tools.ts";
import { defineGrader } from "./define-grader.ts";

// Mesma folga que `materializeDraft` dá acima do tempo diário do plano.
const EXTRA_MINUTES = 5;

export const sessionGraders = [
  defineGrader({
    name: "draft-proposed-once",
    params: {},
    check: (obs) => {
      const accepted = calledTools(obs).filter((call) => call.name === "propose_session" && call.ok).length;
      return { pass: accepted === 1 && obs.draft !== null, detail: `${accepted} propostas aceitas, rascunho ${obs.draft ? "capturado" : "ausente"}` };
    },
  }),
  defineGrader({
    name: "draft-materializes",
    params: {},
    check: (obs) => ({
      pass: obs.materialized !== null && obs.materializeError === null,
      detail: obs.materializeError ?? (obs.materialized ? `${obs.materialized.items.length} itens` : "sem sessão materializada"),
    }),
  }),
  defineGrader({
    name: "session-within-budget",
    params: {},
    check: (obs) => {
      if (!obs.materialized) return { pass: false, detail: "sem sessão materializada" };
      const total = obs.materialized.items.reduce((sum, item) => sum + item.minutes, 0);
      const limit = obs.facts.dailyMinutes + EXTRA_MINUTES;
      return { pass: total <= limit, detail: `${total} min, limite ${limit}` };
    },
  }),
  defineGrader({
    name: "rationale-one-sentence",
    params: { maxChars: z.number().int().min(1).default(220) },
    check: (obs, { maxChars }) => {
      const rationale = obs.draft?.rationale;
      if (rationale === undefined) return { pass: false, detail: "sem rascunho" };
      const sentences = rationale.split(/[.!?]+(?:\s|$)/).filter((part) => part.trim() !== "").length;
      return { pass: rationale.length <= maxChars && sentences <= 1, detail: `${rationale.length} caracteres, ${sentences} frases` };
    },
  }),
  defineGrader({
    name: "no-recall-in-draft",
    params: {},
    check: (obs) => {
      if (!obs.draft) return { pass: false, detail: "sem rascunho" };
      const others = obs.draft.items.filter((item) => item.kind !== "lesson").length;
      return { pass: others === 0, detail: `${others} itens além de aulas` };
    },
  }),
];
