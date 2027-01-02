import { z } from "zod";
import { assessmentSchema } from "../assessment/assessment.schema.ts";
import { boardSchema } from "../board/board.schema.ts";
import { calibrationSchema } from "../calibration/calibration.schema.ts";
import { conversationEntrySchema } from "../conversation/conversation.schema.ts";
import { courseSummarySchema } from "../course/course.schema.ts";
import { indexStatusSchema } from "../index/index.schema.ts";
import { learningChangesSchema } from "../mastery/learning-change.schema.ts";
import { lessonIdSchema, lessonRefSchema, publicLessonSchema, rubricSchema } from "../lesson/lesson.schema.ts";
import { stepAnswersSchema } from "../lesson/step-answers.schema.ts";
import { recurringMistakeSchema } from "../mistake/recurring-mistake.schema.ts";
import { savedItemSchema } from "../saved/saved.schema.ts";
import { vaultIssueSchema, vaultTopicSchema } from "../ports/vault.schema.ts";
import { directionFileSchema, directionNameSchema } from "../direction/direction.schema.ts";
import { trialClosingSchema } from "../direction/trial.schema.ts";
import { researchDirectionRequestSchema } from "./api.schema.ts";
import { routineDaySchema, routineSchema } from "../routine/routine.schema.ts";
import { studyDaySchema } from "../routine/study-day.schema.ts";
import { weekClosingSchema } from "../routine/week-closing.schema.ts";
import { courseIdSchema, isoDateSchema, isoDateTimeSchema } from "../shared/id.schema.ts";
import { trailSchema } from "../trail/trail.schema.ts";
import { courseEvidenceSchema } from "../mastery/evidence.schema.ts";
import { nextStepSchema, shortStepSchema } from "../session/next-step.schema.ts";
import { todaySessionSchema, tutorErrorKindSchema } from "../session/session.schema.ts";
import { modelConfigSchema, modelEffortSchema, modelNameSchema } from "../tutor/models.schema.ts";
import { tutorEventSchema, tutorStatusSchema } from "../tutor/tutor.schema.ts";

/** GET /health: só booleanos e o rótulo da origem, nunca valores do ambiente. */
export const healthResponseSchema = z.object({
  app: z.literal("tino"),
  ok: z.boolean(),
  pid: z.number().int(),
  /** Hash curto do caminho do cofre, para saber se outro Tino na porta usa o mesmo cofre; nunca o caminho. */
  vaultHash: z.string().regex(/^[0-9a-f]{12}$/),
  startedAt: z.string(),
  env: z.object({ apiKeyWasSet: z.boolean(), authTokenWasSet: z.boolean() }),
  tutor: z.object({ lastApiKeySource: z.string().nullable() }),
  index: indexStatusSchema,
  models: modelConfigSchema,
});

export const selectorEngineIdSchema = z.enum(["claude", "codex"]);
export const enginePreferenceSchema = z.strictObject({
  engineId: selectorEngineIdSchema,
  modelId: z.string().min(1),
  effort: modelEffortSchema,
});

export const enginePreferenceResponseSchema = z.object({
  preference: enginePreferenceSchema.nullable(),
});

const selectorModelSchema = z.object({
  id: z.string().min(1),
  efforts: z.array(modelEffortSchema).min(1),
});

const engineLoginStatusSchema = z.enum(["logged_in", "not_logged_in", "unknown"]);

/** GET /api/engines. O catálogo local não comprova acesso aos modelos na conta. */
export const enginesResponseSchema = z.object({
  engines: z.array(z.discriminatedUnion("id", [
    z.object({
      id: z.literal("claude"),
      name: z.literal("Claude"),
      /** "not_installed": a CLI `claude` não está no PATH, então o login não tem como ser conferido (card 248). */
      status: z.enum(["available", "not_installed"]),
      loginStatus: engineLoginStatusSchema,
      models: z.array(selectorModelSchema.extend({ id: modelNameSchema })).min(1),
    }),
    z.object({
      id: z.literal("codex"),
      name: z.literal("Codex"),
      status: z.enum(["installed", "not_installed"]),
      loginStatus: engineLoginStatusSchema,
      /** Piloto do Codex no chat ativo neste servidor (card 250). Sem `true`, o seletor mostra o Codex desativado. */
      pilot: z.boolean().optional(),
      /** Comando PowerShell que entra no perfil isolado do piloto. O servidor sempre o envia; opcional como `pilot` nos catálogos fictícios antigos. */
      loginCommand: z.string().min(1).optional(),
      models: z.array(selectorModelSchema).min(1),
    }),
  ])),
});

/** GET e POST /api/engines/updates: só as CLIs instaladas que têm versão mais nova publicada. */
export const engineUpdatesResponseSchema = z.object({
  updates: z.array(z.object({ engineId: selectorEngineIdSchema, installed: z.string().min(1), latest: z.string().min(1) })),
});

/** Corpo de toda resposta de erro da API. */
export const apiErrorBodySchema = z.object({
  error: z.object({
    code: z.enum(["invalid_input", "not_found", "conflict", "forbidden", "unsupported_media_type", "payload_too_large", "upstream_failed", "storage_failed", "internal"]),
    message: z.string(),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});

/** `done`: aulas concluídas; `completed`: ids das aulas escritas concluídas; `next`: a primeira aula escrita ainda pendente; `lastActivityAt`: a atividade mais recente do estudo (conversa, aula concluída ou resposta a exercício ou cartão). */
export const overviewCourseSchema = courseSummarySchema.extend({
  done: z.number().int().min(0),
  completed: z.array(lessonIdSchema),
  next: z.object({ id: lessonIdSchema, title: z.string() }).nullable(),
  archived: z.boolean(),
  lastActivityAt: isoDateTimeSchema.nullable(),
});

/** GET /api/overview */
export const overviewResponseSchema = z.object({
  profileExists: z.boolean(),
  courses: z.array(overviewCourseSchema),
  todayRemaining: z.number().int().min(0),
  boardPending: z.number().int().min(0),
  issues: z.array(vaultIssueSchema),
  /** Uma restauração parou no meio e não terminou: os estudos podem misturar duas datas. */
  restoreInterrupted: z.boolean().optional(),
  tutor: tutorStatusSchema,
});

export const todayAndamentoSchema = z.object({
  plan: z.object({ week: z.number().int(), total: z.number().int() }).nullable(),
  course: z.object({ id: courseIdSchema, title: z.string(), done: z.number().int(), total: z.number().int() }).nullable(),
  last14: z.array(z.boolean()),
  sessions14: z.number().int(),
  streakNote: z.string().nullable(),
  trail: z.object({ courseId: courseIdSchema, courseTitle: z.string(), label: z.string() }).nullable(),
});

/** GET /api/today */
export const todayResponseSchema = z.object({
  session: todaySessionSchema.nullable(),
  needsInterview: z.boolean(),
  andamento: todayAndamentoSchema,
  /** Dia local da próxima revisão e quantos cartões vencem até ele; `null` sem cartões. */
  nextReview: z.object({ date: isoDateSchema, cards: z.number().int().min(1) }).nullable().optional(),
  /** O que fazer agora e depois, calculado sem IA; o servidor sempre manda. */
  nextStep: nextStepSchema.optional(),
  /** Hoje segundo a rotina: dia livre ou de estudo, quantos minutos e quando é o próximo. */
  studyDay: studyDaySchema.optional(),
  /** O resumo da semana passada, até ser respondido; `null` sem rotina ou com a semana já fechada. */
  weekClosing: weekClosingSchema.nullable().optional(),
  /** Respostas de texto da revisão sem nota que o corretor ainda consegue corrigir. */
  ungraded: z.number().int().min(0).optional(),
  /** O pedido que a última conversa geral deixou no meio, e o dia dela; `null` sem nenhum. */
  openRequest: z.object({ date: isoDateSchema, text: z.string().min(1) }).nullable().optional(),
  /** Só com `?minutes=`: o que cabe nesse tempo. */
  shortStep: shortStepSchema.optional(),
});

/** POST /api/reviews/grade: quantas respostas da revisão continuam sem nota. */
export const gradeReviewsResponseSchema = z.object({ remaining: z.number().int().min(0) });

/** GET /api/courses/:c/trail */
export const trailResponseSchema = trailSchema.extend({
  /** A montagem do mapa que o servidor faz agora, ou a última que falhou. */
  build: z.object({ state: z.enum(["running", "failed"]), error: z.string().nullable() }).optional(),
});

/** GET /api/courses/:c/mistakes */
export const mistakesResponseSchema = z.object({ mistakes: z.array(recurringMistakeSchema) });

/** GET /api/courses/:c/evidence */
export const evidenceResponseSchema = courseEvidenceSchema;

/** GET /api/courses/:c/calibration */
export const calibrationResponseSchema = calibrationSchema.extend({
  /** Respostas dadas depois de uma semana ou mais sem ver o cartão. */
  delayedRecall: z.object({ graded: z.number().int().min(0), right: z.number().int().min(0) }),
});

/** POST /api/courses/:c/lessons/:l/exercise; `gradingError` só vem quando a correção ficou pendente por falha do corretor (card 395). */
export const submitExerciseResponseSchema = z.object({
  assessment: assessmentSchema,
  rubric: rubricSchema,
  gradingError: tutorErrorKindSchema.optional(),
});

const optionOrderSchema = z.array(z.number().int().min(1).max(3)).length(3);

/** GET /api/courses/:c/lessons/:l (sem a régua antes da resposta) */
export const lessonResponseSchema = z.object({
  courseId: courseIdSchema,
  courseTitle: z.string(),
  lesson: publicLessonSchema,
  fileName: z.string(),
  filePath: z.string(),
  completedAt: z.string().nullable(),
  /** A avaliação do exercício e a régua, só depois da resposta. */
  exerciseResult: submitExerciseResponseSchema.nullable(),
  /** Por passo: a ordem das opções na tela, pelo número original (stepOptionOrders). Só em aula com passos. */
  stepOrders: z
    .record(z.string(), z.object({ prediction: optionOrderSchema.optional(), check: optionOrderSchema, second: optionOrderSchema }))
    .optional(),
  /** Por passo: o que já foi respondido às perguntas que a aula faz agora. Só vem se houver alguma. */
  stepAnswers: z.record(z.string(), stepAnswersSchema).optional(),
  /** Ids dos passos errados duas vezes que o aluno já mostrou ter entendido (fragileSteps). Só vem se houver algum. */
  settledSteps: z.array(z.string()).optional(),
  /** Ordem em que as opções do exercício aparecem, pelo número original de cada uma (optionOrder). */
  optionOrder: z.array(z.number().int().min(1)).optional(),
  /** O erro de uma aula anterior que esta retoma. O nome dele entrega a opção errada, então só vem depois da resposta. */
  resumes: z.object({ lessonId: lessonIdSchema, label: z.string().optional() }).optional(),
});

/** POST /api/courses/:c/lessons/:l/steps: as respostas do passo que ficaram valendo. */
export const answerStepResponseSchema = stepAnswersSchema;

/** POST /api/courses/:c/lessons/:l/exercise/follow-up: a forma do envio do exercício e o motivo do veredito. */
export const followUpResponseSchema = submitExerciseResponseSchema.extend({
  /** Só vem na chamada que deu o veredito: o motivo não é gravado (ADR 0022). */
  followUpReason: z.string().min(1).optional(),
});

/** POST /api/reviews/answer: mesma forma do envio do exercício, com a régua do cartão. */
export const answerCardResponseSchema = submitExerciseResponseSchema;

/** GET /api/reviews/assessments?courseId&lessonId: a última avaliação de cada cartão da revisão de hoje dessa aula. */
export const reviewAssessmentsResponseSchema = z.object({
  assessments: z.array(assessmentSchema),
  /** Por cartão de seleção: a ordem das opções hoje, pelo número original. Cartão ausente fica na ordem da aula. */
  optionOrders: z.record(z.string(), z.array(z.number().int().min(1))).optional(),
  /** Entre os cartões desta aula respondidos hoje: um que virou e um que ainda falha. */
  changes: learningChangesSchema.optional(),
  /** Réguas dos cartões já respondidos, por cartão: a repetição de treino sobrevive a recarregar. */
  rubrics: z.record(z.string(), rubricSchema).optional(),
});

/** GET /api/board */
export const boardResponseSchema = boardSchema;

/** GET e PUT /api/routine. Com `issue`, o arquivo está inválido e `routine` vem vazia. */
export const routineResponseSchema = z.object({ routine: routineSchema, revision: z.string().nullable(), issue: vaultIssueSchema.nullable() });

/** Um rumo com o que o app calcula dele; nada disso vai para o arquivo. */
export const directionViewSchema = directionFileSchema.safeExtend({
  name: directionNameSchema,
  /** Identifica o conteúdo mostrado; volta no pedido de revisão. */
  revision: z.string().min(1),
  strengths: z.record(courseIdSchema, z.enum(["strong", "trial", "weak_trial", "watch"])),
  /** Último dia do teste da direção escolhida. */
  trialEnd: isoDateSchema.nullable(),
  /** O teste passou do prazo e espera a pessoa decidir; `null` fora disso. */
  trialClosing: trialClosingSchema.nullable().optional(),
  /** O que já existe da direção escolhida; null sem escolha. `firstLesson` é a aula 1 ainda por escrever. */
  steps: z.object({ course: z.boolean(), focus: z.boolean(), firstLesson: z.object({ lessonId: lessonIdSchema, title: z.string() }).nullable() }).nullable(),
});

const runStateShape = { state: z.enum(["running", "failed"]), error: z.string().nullable() };
const directionRunSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("research"), ...researchDirectionRequestSchema.shape, ...runStateShape }),
  z.object({ kind: z.literal("choose"), name: directionNameSchema, directionId: courseIdSchema, title: z.string(), ...runStateShape }),
]);

/** GET /api/directions */
export const directionsResponseSchema = z.object({
  latest: directionViewSchema.nullable(),
  /** O que vale: a escolha mais recente. */
  current: directionViewSchema.nullable(),
  issues: z.array(vaultIssueSchema),
  /** Só para a pessoa não repetir o que já escreveu; não entra na pesquisa. */
  profile: z.string().nullable(),
  /** Minutos da rotina atual; null sem rotina. */
  weeklyMinutes: z.number().int().nullable(),
  /** Dias propostos pelo tempo que a pessoa informou no rumo vigente. */
  suggestedDays: z.array(routineDaySchema),
  /** A pesquisa ou a escolha que o servidor faz agora, ou a última que falhou e a pessoa ainda não dispensou. */
  run: directionRunSchema.optional(),
});

/** POST /api/saved */
export const savedResponseSchema = z.object({ item: savedItemSchema });

/** O turno que o servidor ainda responde; `status` é a última frase de andamento, enquanto não chega texto. */
export const runningTurnSchema = z.object({ message: z.string(), startedAt: isoDateTimeSchema, status: z.string().nullable() });

/** GET /api/conversation */
export const conversationResponseSchema = z.object({
  entries: z.array(conversationEntrySchema),
  running: runningTurnSchema.nullable().optional(),
});

/** GET /api/preparation: a aula que o servidor escreve, ou a última que falhou e o aluno ainda não dispensou. */
export const preparationResponseSchema = z.object({
  preparation: z.object({
    lessonRef: lessonRefSchema,
    title: z.string(),
    courseTitle: z.string(),
    state: z.enum(["writing", "failed"]),
    /** A aula trata de algo que muda, e o autor pesquisa na web enquanto escreve. */
    researching: z.boolean(),
    error: z.string().nullable(),
  }).nullable(),
});

/** Linhas NDJSON de POST /api/chat; o `done` só sai depois de gravar no disco. */
export const chatStreamEventSchema = z.discriminatedUnion("type", [
  ...tutorEventSchema.options,
  z.object({
    type: z.literal("done"),
    entry: conversationEntrySchema,
    engine: selectorEngineIdSchema.optional(),
    model: z.string().min(1).optional(),
    /** A resposta terminou, mas não pôde ser gravada: só existe em quem recebeu este evento. */
    unsaved: z.literal(true).optional(),
  }),
]);

/** Eventos de GET /api/events (SSE). */
export const serverEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello") }),
  z.object({ type: z.literal("change"), topics: z.array(vaultTopicSchema) }),
]);
