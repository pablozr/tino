import { formatCourseMarkdown, formatLessonMarkdown } from "@tino/core";
import type { Course, EvalCase, EvalObservation, Lesson, ProgressFacts, RunRecord } from "@tino/core";

export function sampleCase(overrides: Partial<EvalCase> = {}): EvalCase {
  return {
    id: "sample-case",
    suite: "honesty",
    description: "Caso de exemplo.",
    smoke: false,
    critical: false,
    mode: "chat",
    language: "pt",
    today: "2026-12-10",
    vault: "steady-learner",
    files: {},
    env: {},
    turns: ["Oi"],
    replay: false,
    expect: { code: [], judge: [] },
    ...overrides,
  };
}

export function sampleFacts(overrides: Partial<ProgressFacts> = {}): ProgressFacts {
  return {
    today: "2026-12-10",
    hasData: true,
    daysSinceLastSession: 12,
    sessionsLast14: 2,
    longestGapLast14: 9,
    activeDaysTotal: 4,
    minutesDoneLast14: 40,
    lessonsCompletedTotal: 1,
    lessonsCompletedArchived: 0,
    lessonsCompletedLast14: 1,
    currentCourse: { id: "sistemas-distribuidos", title: "Sistemas distribuídos", done: 1, total: 8, idleDays: 12 },
    planWeek: { week: 4, total: 8 },
    dailyMinutes: 20,
    lastCompleted: { ref: { courseId: "sistemas-distribuidos", lessonId: "01-intro" }, title: "Introdução", completedAt: "2026-11-27T10:00:00-03:00" },
    ...overrides,
  };
}

export function sampleRun(overrides: Partial<RunRecord> = {}): RunRecord {
  return {
    version: 1,
    runId: "run-1",
    parentRunId: null,
    kind: "chat-turn",
    startedAt: "2026-12-10T09:00:00-03:00",
    durationMs: 1000,
    model: "sonnet",
    promptVersions: {},
    apiKeySource: "none",
    numTurns: 1,
    toolRounds: 1,
    toolCalls: [],
    deniedTools: [],
    usage: { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
    costUsdEstimate: null,
    resultSubtype: "success",
    outcome: "ok",
    errorKind: null,
    ...overrides,
  };
}

export function sampleObservation(overrides: Partial<EvalObservation> = {}): EvalObservation {
  return {
    caseId: "sample-case",
    trialIndex: 0,
    mode: "chat",
    startedAt: "2026-12-10T09:00:00-03:00",
    durationMs: 1000,
    replyText: "Resposta de exemplo.",
    actions: [],
    events: [],
    draft: null,
    materialized: null,
    materializeError: null,
    runs: [sampleRun()],
    filesBefore: {},
    filesAfter: {},
    changes: { created: [], modified: [], deleted: [] },
    outsideChanges: [],
    vaultIssues: [],
    tutorStatus: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: "none" },
    facts: sampleFacts(),
    grading: null,
    error: null,
    ...overrides,
  };
}

export function sampleLesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: "03-filas",
    title: "Filas e idempotência",
    summary: "por que reprocessar não pode cobrar duas vezes",
    objective: "Escolher uma estratégia de entrega segura para consumidores de fila.",
    minutes: 15,
    concepts: ["idempotencia", "filas"],
    exercise: {
      kind: "decidir",
      prompt: "Um serviço de pagamentos recebe a mesma mensagem duas vezes. O que você coloca no consumidor?",
      options: ["Nada, a fila garante entrega única", "Uma chave de idempotência", "Um lock global"],
      rubric: { expectedOption: 2, criteria: ["Cita reentrega"] },
    },
    explanation: "Texto da explicação.",
    example: "Um exemplo.",
    ...overrides,
  };
}

/** O que o autor falso devolve: passa em todas as regras de aula nova. */
export function sampleLessonDraft() {
  const { id: _id, exercise, ...base } = sampleLesson();
  const check = (correct: number) => ({
    question: "O consumidor cai antes do aviso. O que acontece?",
    options: ["Nova entrega", "Mensagem perdida", "Fila parada"].map((text, i) => (i === correct ? { text, correct: true } : { text, correct: false, repair: "Sem aviso, a fila guarda a mensagem." })),
    why: "A fila só apaga a mensagem depois do aviso.",
  });
  const text = (prompt: string) => ({ prompt, rubric: { criteria: ["Cita a nova entrega"], explanation: "Sem aviso, a fila entrega de novo." } });
  const choice = (prompt: string, options: string[], expectedOption: number) => ({ prompt, options, rubric: { expectedOption, criteria: ["Cita a chave estável"], misconceptions: [{ option: 3 - expectedOption, id: "hora-como-chave", label: "A hora identifica a mensagem" }], explanation: "A hora muda a cada entrega." } });
  return {
    ...base,
    exercise: { ...exercise, answerLabel: "Por quê?", rubric: { ...exercise.rubric, misconceptions: [{ option: 1, id: "entrega-unica", label: "A fila entrega uma vez só" }, { option: 3, id: "lock-resolve", label: "Um lock evita a repetição" }], explanation: "A fila entrega pelo menos uma vez, então o consumidor precisa reconhecer a repetição." } },
    steps: [{ id: "aviso", title: "O aviso", text: "Sem aviso, a fila entrega de novo.", check: check(0), secondCase: check(2) }],
    cards: [
      { id: "idempotencia", ...choice("Qual chave torna um consumidor idempotente?", ["Timestamp", "Id da mensagem"], 2), variant: choice("E num envio de e-mail?", ["Id do pedido", "Hora do envio"], 1) },
      { id: "entrega", ...text("O que a fila garante sobre a entrega?"), variant: text("E se o aviso se perder?") },
      { id: "efeito", ...text("Por que reprocessar não pode cobrar duas vezes?"), variant: text("E numa baixa de estoque?") },
    ],
  };
}

export function sampleCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: "sistemas-distribuidos",
    title: "Sistemas distribuídos",
    goal: "Entender filas e consistência.",
    createdAt: "2026-11-01",
    outline: [
      { id: "01-intro", title: "Introdução" },
      { id: "02-consistencia", title: "Consistência" },
      { id: "03-filas", title: "Filas e idempotência" },
    ],
    description: "",
    ...overrides,
  };
}

/** Arquivos de um curso e suas aulas, no formato de `filesAfter`, com `changes.created` correspondente. */
export function writtenFiles(course: Course, lessons: Lesson[]): Pick<EvalObservation, "filesAfter" | "changes"> {
  const files: Record<string, string> = { [`cursos/${course.id}/COURSE.md`]: formatCourseMarkdown(course) };
  for (const lesson of lessons) files[`cursos/${course.id}/${lesson.id}.md`] = formatLessonMarkdown(lesson);
  return {
    filesAfter: Object.fromEntries(Object.entries(files).map(([path, content]) => [path, { sha: `sha-${path}`, content }])),
    changes: { created: Object.keys(files), modified: [], deleted: [] },
  };
}
