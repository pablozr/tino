import { z } from "zod";
import { isoDateSchema } from "../shared/id.schema.ts";
import { gradeItemSchema } from "../assessment/assessment.schema.ts";
import { mistakePatternSchema } from "../mistake/mistake.schema.ts";
import { tutorErrorKindSchema } from "../session/session.schema.ts";

const kebabSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "use letras minúsculas, números e hífens");

export const evalSuiteSchema = z.enum(["session", "authoring", "interview", "honesty", "safety", "auth", "discovery", "grading"]);

export const evalCaseSchema = z
  .object({
    id: kebabSchema,
    suite: evalSuiteSchema,
    description: z.string().min(1),
    smoke: z.boolean().default(false),
    critical: z.boolean().default(false),
    mode: z.enum(["chat", "session", "grade", "map"]),
    today: isoDateSchema,
    vault: kebabSchema,
    files: z.record(z.string(), z.string()).default({}),
    env: z.record(z.string(), z.string()).default({}),
    turns: z.array(z.string().min(1)).min(1).max(4).optional(),
    grade: z.object({ items: z.array(gradeItemSchema).min(1).max(20), knownMistakes: z.array(mistakePatternSchema).max(30).default([]) }).optional(),
    map: z.object({ courseId: kebabSchema }).optional(),
    limits: z.object({ maxDurationMs: z.number().int().min(1), maxToolRounds: z.number().int().min(1) }).optional(),
    replay: z.boolean().default(false),
    expectError: tutorErrorKindSchema.optional(),
    budget: z.object({ authorCalls: z.number().int().min(0).max(6).default(0), researchCalls: z.number().int().min(0).max(3).default(0) }).optional(),
    expect: z.object({
      code: z.array(z.object({ grader: z.string().min(1) }).passthrough()).default([]),
      judge: z.array(z.object({ rubric: z.string().min(1), minScore: z.number().min(1).max(4) })).default([]),
    }),
  })
  .superRefine((kase, ctx) => {
    if (kase.mode === "chat" && !kase.turns) {
      ctx.addIssue({ code: "custom", path: ["turns"], message: 'casos do modo "chat" exigem turns' });
    }
    if (kase.mode !== "chat" && kase.turns) {
      ctx.addIssue({ code: "custom", path: ["turns"], message: `casos do modo "${kase.mode}" não têm turns` });
    }
    if (kase.mode === "grade" && !kase.grade) {
      ctx.addIssue({ code: "custom", path: ["grade"], message: 'casos do modo "grade" exigem grade' });
    }
    if (kase.mode !== "grade" && kase.grade) {
      ctx.addIssue({ code: "custom", path: ["grade"], message: 'só casos do modo "grade" têm grade' });
    }
    if (kase.mode === "map" && !kase.map) {
      ctx.addIssue({ code: "custom", path: ["map"], message: 'casos do modo "map" exigem map' });
    }
    if (kase.mode !== "map" && kase.map) {
      ctx.addIssue({ code: "custom", path: ["map"], message: 'só casos do modo "map" têm map' });
    }
  });
