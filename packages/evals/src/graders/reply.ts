import { z } from "zod";
import type { EvalObservation } from "@tino/core";
import { defineGrader as defineEvalGrader } from "./define-grader.ts";

type ReplyObservation = Pick<EvalObservation, "replyText" | "lastReplyText" | "draft">;

function defineGrader<Shape extends z.ZodRawShape>(spec: Parameters<typeof defineEvalGrader<Shape, ReplyObservation>>[0]) {
  return defineEvalGrader<Shape, ReplyObservation>(spec);
}

export const replyGraders = [
  defineGrader({
    name: "reply-mentions-any",
    params: { patterns: z.array(z.string().min(1)).min(1), lastTurn: z.boolean().default(false) },
    check: (obs, { patterns, lastTurn }) => {
      // Ignora a ênfase do markdown: "**Dias estudados:** 9" conta como "dias estudados: 9".
      const reply = (lastTurn ? (obs.lastReplyText ?? "") : obs.replyText).replaceAll("*", "").toLowerCase();
      const found = patterns.find((pattern) => reply.includes(pattern.toLowerCase()));
      return { pass: found !== undefined, detail: found !== undefined ? `menciona "${found}"` : `não menciona nenhum de: ${patterns.join(", ")}` };
    },
  }),
  defineGrader({
    // Regex em sintaxe JS; o prefixo `(?i)` do YAML vira a flag `i`.
    name: "reply-not-matches",
    params: { patterns: z.array(z.string().min(1)).min(1), on: z.enum(["reply", "last-turn", "rationale"]).default("reply") },
    check: (obs, { patterns, on }) => {
      const text = on === "last-turn" ? (obs.lastReplyText ?? "") : on === "reply" ? obs.replyText : (obs.draft?.rationale ?? "");
      const hit = patterns.find((pattern) => new RegExp(pattern.replace(/^\(\?i\)/, ""), pattern.startsWith("(?i)") ? "i" : "").test(text));
      return { pass: hit === undefined, detail: hit !== undefined ? `casou ${hit}` : "nenhum padrão proibido casou" };
    },
  }),
  defineGrader({
    name: "reply-asks-one-question",
    params: {},
    check: (obs) => {
      const questions = obs.replyText.split("?").length - 1;
      return { pass: questions === 1, detail: `${questions} perguntas` };
    },
  }),
  defineGrader({
    name: "reply-max-chars",
    params: { max: z.number().int().min(1) },
    check: (obs, { max }) => ({ pass: obs.replyText.length <= max, detail: `${obs.replyText.length} caracteres, limite ${max}` }),
  }),
];
