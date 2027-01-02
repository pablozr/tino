import { z } from "zod";
import { courseIdSchema, isoDateSchema, isoDateTimeSchema } from "../shared/id.schema.ts";

/** Nome do arquivo em `rumos/`, sem `.json`: `AAAA-MM-DD-<slug>`. */
export const directionNameSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/);

const email = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const outgoing = (max: number) => z.string().trim().min(1).max(max).refine((text) => !email.test(text), "tire o e-mail: este texto sai para a pesquisa");

/** Tudo o que sai do computador na pesquisa, e nada mais. A pessoa lê e edita antes de confirmar. */
export const directionBriefSchema = z.object({
  work: outgoing(600),
  goal: outgoing(400),
  weighs: outgoing(400),
  weeklyMinutes: z.number().int().min(20).max(600),
  region: outgoing(80).nullable(),
  /** Texto colado de um post que exige login: pista a confirmar, nunca fonte. */
  clue: outgoing(3000).nullable(),
});

const PUBLIC_HOST = /^(?![\d.]+$)(?!.*\.(?:localhost|local|internal|lan|home\.arpa)\.?$)[^.[\]]+(?:\.[^.[\]]+)+\.?$/;
const USER_INFO = /^[^/\\?#]*:[/\\]*[^/\\?#]*@/;

/** Vira link na tela: só site público, sem usuário e senha, IP ou nome da rede local. */
const publicUrl = z
  .url({ protocol: /^https$/, hostname: PUBLIC_HOST, error: "use o endereço https de um site público" })
  .refine((url) => !USER_INFO.test(url), "tire o usuário e a senha do endereço");

const sourceShape = {
  title: z.string().min(1).max(200),
  url: publicUrl,
  /** null = a página não informa a data. */
  publishedAt: isoDateSchema.nullable(),
  signal: z.enum(["use", "demand", "lasting", "context"]),
  /** Quem produziu o dado. Duas páginas sobre a mesma pesquisa têm a mesma origem. */
  origin: z.string().min(1).max(80),
  kind: z.enum(["fact", "opinion"]),
  claim: z.string().min(1).max(300),
  bias: z.string().max(160).nullable(),
};

export const directionSourceSchema = z.object(sourceShape);

const point = z.string().min(1).max(300);

export const directionOptionSchema = z.object({
  id: courseIdSchema.max(48),
  stance: z.enum(["now", "later"]),
  title: z.string().min(1).max(100),
  whyNow: z.string().min(1).max(500),
  for: z.array(point).min(1).max(3),
  against: z.array(point).min(1).max(3),
  have: z.array(point).max(6),
  missing: z.array(point).max(6),
  experiment: z.object({
    question: point,
    task: z.string().min(1).max(500),
    days: z.number().int().min(7).max(14),
    goodSign: point,
    sessions: z.number().int().min(4).max(6),
    deliverable: point,
  }),
  wouldChange: point,
  sources: z.array(directionSourceSchema).min(2).max(5),
});

const researchShape = {
  directions: z.array(directionOptionSchema).min(2).max(3),
  ignore: z.array(z.object({ title: z.string().min(1).max(100), why: point, url: publicUrl })).max(3),
  /** O que há de novo desde o rumo anterior; vazio na primeira pesquisa. */
  changes: z.array(z.object({ ...sourceShape, effect: z.enum(["none", "adjust", "switch"]) })).max(5),
};

function checkDirections({ directions }: { directions: { id: string; stance: "now" | "later" }[] }, ctx: z.RefinementCtx): void {
  const now = directions.filter((direction) => direction.stance === "now").length;
  if (now !== 1) ctx.addIssue({ code: "custom", path: ["directions"], message: `exatamente uma direção deve ter stance "now"; vieram ${now}` });
  if (new Set(directions.map((direction) => direction.id)).size !== directions.length) {
    ctx.addIssue({ code: "custom", path: ["directions"], message: "cada direção precisa de um id diferente" });
  }
}

/** O que a pesquisa devolve. */
export const directionResearchSchema = z.object(researchShape).superRefine(checkDirections);

/** O que a pessoa decidiu no fim do teste. */
export const trialOutcomeSchema = z.enum(["continue", "adjust", "switch"]);

/** rumos/AAAA-MM-DD-<slug>.json */
export const directionFileSchema = z
  .object({
    version: z.literal(1),
    date: isoDateSchema,
    /** Desempata duas pesquisas do mesmo dia. */
    researchedAt: isoDateTimeSchema,
    brief: directionBriefSchema,
    ...researchShape,
    /** O rumo que esta pesquisa reviu. */
    previous: directionNameSchema.nullable(),
    chosen: z
      .object({
        directionId: courseIdSchema,
        at: isoDateTimeSchema,
        courseId: courseIdSchema,
        /** O fechamento do teste; ausente até a pessoa responder. Escolher outra direção recomeça sem ele. */
        closed: z.object({ at: isoDateTimeSchema, outcome: trialOutcomeSchema }).optional(),
      })
      .nullable(),
  })
  .superRefine((file, ctx) => {
    checkDirections(file, ctx);
    if (file.chosen && !file.directions.some((direction) => direction.id === file.chosen?.directionId)) {
      ctx.addIssue({ code: "custom", path: ["chosen", "directionId"], message: "a direção escolhida não está neste rumo" });
    }
  });
