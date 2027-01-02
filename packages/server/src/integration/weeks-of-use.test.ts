import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_LIMITS } from "@tino/agent";
import type { ToolContext } from "@tino/agent";
import { addDays, openMistakes, overviewResponseSchema, toLocalDate, todayResponseSchema } from "@tino/core";
import type { DirectionTask, GraderPort, Lesson, TodayResponse } from "@tino/core";
import { createSqliteIndex } from "@tino/index";
import { createFileVault } from "@tino/vault";
import { afterEach, expect, it, vi } from "vitest";
import { readStateTool } from "../../../agent/src/tools/read-state.tool.ts";
import { directionFileSample, optionSample } from "../../../core/src/direction/direction.test-data.ts";
import { createApp } from "../http/create-app.ts";
import { createRunningWork } from "../queue/running-work.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { directionRoutes } from "../routes/direction.routes.ts";
import { lessonRoutes } from "../routes/lesson.routes.ts";
import { overviewRoutes } from "../routes/overview.routes.ts";
import { progressRoutes } from "../routes/progress.routes.ts";
import { reviewRoutes } from "../routes/review.routes.ts";
import { routineRoutes } from "../routes/routine.routes.ts";
import { studyRoutes } from "../routes/study.routes.ts";
import { todayRoutes } from "../routes/today.routes.ts";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { createEnsureToday } from "../usecases/ensure-today.ts";
import { focusFirstCourse } from "../usecases/focus-course.ts";
import { createGradePending } from "../usecases/grade-pending.ts";
import { createPreparations } from "../usecases/preparations.ts";
import { buildTodayView } from "../usecases/today-view.ts";

const vaults = createTempVaults();
const open = new Set<() => Promise<void>>();
afterEach(async () => {
  for (const close of open) await close();
  await vaults.cleanup();
});

let clock = new Date(2026, 11, 7, 8);
const now = () => new Date(clock);
const today = () => toLocalDate(clock);
const at = (month: number, day: number, hour = 9, minute = 0) => void (clock = new Date(month === 12 ? 2026 : 2027, month - 1, day, hour, minute));
const keyOf = (ref: { courseId: string; lessonId: string }, cardId: string) => `${ref.courseId}/${ref.lessonId}#${cardId}`;

/** Corrige pela primeira palavra da resposta; `online` desligado é o corretor sem rede. */
const grading = { online: true };
const grader: GraderPort = {
  async grade({ items }) {
    if (!grading.online) return { ok: false, error: { kind: "network", message: "sem rede" } };
    return {
      ok: true,
      value: {
        model: "simulado",
        runId: "r1",
        results: items.map(({ id, answer, criteria }) => ({
          id,
          status: "graded" as const,
          mistake: null,
          reasoning: null,
          criteria: criteria.map((criterion) => answer.startsWith("certo")
            ? { criterion, verdict: "atendido" as const, evidence: answer, justification: "ok" }
            : { criterion, verdict: "nao_atendido" as const, evidence: "", justification: "falta" }),
        })),
      },
    };
  },
  checkFollowUp: () => Promise.reject(new Error("não usado")),
};

const SUBJECTS = ["Entrada", "Regra", "Prova", "Limite", "Parecer"];
const lessonIds = SUBJECTS.map((_, i) => `0${i + 1}-passo`);

function lesson(id: string, title: string): Lesson {
  const options = ["Uma", "Duas", "Três"];
  return {
    id, title, summary: `Sobre ${title}.`, objective: `Decidir sobre ${title}.`, minutes: 15, concepts: [title.toLowerCase()],
    exercise: {
      kind: "decidir", prompt: `${title}: o que você faz?`, options, answerLabel: "Por quê?",
      rubric: { expectedOption: 2, criteria: ["Diz por quê"], explanation: "Duas.", misconceptions: [{ option: 1, id: "troca-ordem", label: "Troca a ordem" }] },
    },
    check: { question: `O que é ${title}?`, answer: "É isso." },
    cards: [
      { id: "vale", kind: "selecao", prompt: `${title}: qual vale?`, options, rubric: { expectedOption: 2, criteria: ["Duas"] } },
      { id: "motivo", kind: "texto", prompt: `${title}: por quê?`, rubric: { criteria: ["Explica"] } },
      { id: "limite", kind: "texto", prompt: `${title}: quando não vale?`, rubric: { criteria: ["Cita o limite"] } },
    ],
    explanation: `Texto de ${title}.`, example: "Um exemplo.",
  };
}

/** O servidor com as peças reais sobre o cofre em disco; só o relógio, o autor e o corretor são simulados. */
async function start(root: string) {
  const log = () => {};
  const vault = focusFirstCourse(createFileVault({ root, log }), log);
  const index = createSqliteIndex({ file: ":memory:", vaultRoot: root, source: vault });
  const serialize = createSerialQueue();
  const writeCourse = async (id: string) => {
    await vault.writeCourse({
      id, title: `Curso ${id}`, goal: "Decidir.", description: "Simulado.", createdAt: "2026-12-07",
      outline: SUBJECTS.map((title, i) => ({ id: lessonIds[i]!, title, concepts: [{ id: title.toLowerCase(), label: title, ...(i > 0 ? { requires: [SUBJECTS[i - 1]!.toLowerCase()] } : {}) }] })),
    });
    for (const [i, title] of SUBJECTS.entries()) await vault.writeLesson(id, lesson(lessonIds[i]!, title));
  };
  const tutor = createScriptedTutor({ course: async ({ courseId }) => (await serialize(() => writeCourse(courseId)), { ok: true, value: null }) });
  const preparations = createPreparations({ vault, tutor });
  const ensureToday = createEnsureToday({ vault, now, serialize });
  const gradePending = createGradePending({ vault, grader, now, serialize });
  const server = await startTestServer((port) => createApp({
    port, devOrigins: false, webDist: null, log,
    routers: [
      overviewRoutes({ vault, tutor, now }),
      todayRoutes({ vault, index, ensureToday, now, serialize, answering: () => false }),
      lessonRoutes({ vault, tutor, grader, now, preparations, serialize }),
      progressRoutes({ vault, now, serialize }),
      studyRoutes({ vault, serialize }),
      routineRoutes({ vault, now, serialize }),
      reviewRoutes({ vault, now, serialize, gradePending, log }),
      directionRoutes({ vault, tutor, now, runs: createRunningWork<DirectionTask>(), preparations, serialize, log }),
    ],
  }));
  const close = async () => {
    open.delete(close);
    await preparations.stopAll();
    await server.close();
    index.close();
  };
  open.add(close);
  return {
    vault, index, writeCourse, close,
    async api(method: string, path: string, body: unknown = {}): Promise<unknown> {
      const res = await send(server.port, { method, path: `/api/${path}`, ...(method === "GET" ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
      if (res.status >= 400) throw new Error(`${today()} ${method} ${path} ${res.status}: ${res.text}`);
      index.markDirty();
      return res.json;
    },
  };
}

it("quatro semanas de uso irregular: Agora, revisão, contagens e fechamentos seguem o que está no cofre", async () => {
  const { root } = await vaults.make();
  // O curso da fixture não entra na história.
  await rm(join(root, "cursos", "exemplo"), { recursive: true });
  await rm(join(root, "progresso.json"));
  let app = await start(root);
  const studied = new Set<string>();
  const scheduled = new Set<string>();

  const view = async () => todayResponseSchema.parse(await app.api("GET", "today"));

  /** O que vale em qualquer momento, conferido contra os arquivos do cofre. */
  async function check(): Promise<TodayResponse> {
    const shown = await view();
    const { archived } = await app.vault.readStudies();
    const pending = (shown.session?.items ?? []).filter((item) => item.status === "pending");
    const answeredToday = (await app.vault.listAssessments({ from: today(), to: today() })).map(({ item }) => (item.target === "card" ? keyOf(item, item.cardId) : ""));

    expect(pending.filter((item) => archived.includes(item.lessonRef.courseId)), `${today()}: pendente de estudo arquivado`).toEqual([]);
    const cards = (shown.session?.items ?? []).flatMap((item) => (item.kind === "review" ? item.cards.map((card) => ({ key: keyOf(item.lessonRef, card.id), status: card.status })) : []));
    expect(cards.length, `${today()}: cartões no dia`).toBeLessThanOrEqual(10);
    expect(cards.filter((card) => card.status === "pending" && answeredToday.includes(card.key)), `${today()}: respondido hoje e ainda pendente`).toEqual([]);

    for (const step of [shown.nextStep?.now, shown.nextStep?.then]) {
      if (step?.kind === "review" || step?.kind === "continue_review") {
        for (const { lessonRef } of step.lessons) expect(pending, `${today()}: passo fora da sessão`).toContainEqual(expect.objectContaining({ kind: "review", lessonRef }));
      }
      if (step?.kind === "start_lesson" || step?.kind === "continue_lesson") {
        expect(archived).not.toContain(step.lessonRef.courseId);
        await app.api("GET", `courses/${step.lessonRef.courseId}/lessons/${step.lessonRef.lessonId}`);
      }
    }

    const days = [...studied].filter((date) => date > addDays(today(), -14)).length;
    expect(shown.andamento.sessions14, `${today()}: dias com estudo`).toBe(days);
    const ctx = { vault: app.vault, index: app.index, now, limits: DEFAULT_LIMITS, counters: new Map(), onCall: () => {}, emit: () => {}, signal: new AbortController().signal } as unknown as ToolContext;
    expect((await readStateTool.call({}, ctx)).text).toContain(`dias com estudo nos últimos 14: ${days}`);
    expect(overviewResponseSchema.parse(await app.api("GET", "overview")).todayRemaining, `${today()}: contador do menu`).toBe(pending.length);

    const state = await app.vault.readReviewState();
    for (const key of Object.keys(state.cards)) scheduled.add(key);
    expect(Object.keys(state.cards).sort(), `${today()}: cartão sumiu`).toEqual([...scheduled].sort());
    return shown;
  }

  /** O índice refeito do zero, só com os arquivos, dá a mesma tela. */
  async function checkRebuilt(shown: TodayResponse) {
    const index = createSqliteIndex({ file: ":memory:", vaultRoot: root, source: app.vault });
    await index.rebuild();
    expect(todayResponseSchema.parse(JSON.parse(JSON.stringify(await buildTodayView({ vault: app.vault, index, now }))))).toEqual(shown);
    index.close();
  }

  /** Na data prometida por "próxima revisão", o dia traz os cartões prometidos. */
  async function checkPromise({ nextReview }: TodayResponse) {
    if (!nextReview) return;
    const dir = await mkdtemp(join(tmpdir(), "tino-semanas-"));
    try {
      await cp(root, dir, { recursive: true });
      const vault = createFileVault({ root: dir });
      await createEnsureToday({ vault, now: () => new Date(`${nextReview.date}T09:00:00`), serialize: createSerialQueue() }).ensure();
      const state = await vault.readReviewState();
      const due = ((await vault.readToday())?.items ?? [])
        .flatMap((item) => (item.kind === "review" ? item.cards.map((card) => state.cards[keyOf(item.lessonRef, card.id)]!) : []))
        .filter((card) => toLocalDate(new Date(card.fsrs.due)) <= nextReview.date);
      expect(due.length, `${today()}: promessa para ${nextReview.date}`).toBe(nextReview.cards);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  const openDay = async () => {
    await app.api("POST", "today/ensure");
    return check();
  };

  async function study(courseId: string, lessonId: string, option: number) {
    await app.api("POST", `courses/${courseId}/lessons/${lessonId}/exercise`, { option, text: option === 2 ? "certo, por isso" : "não sei", elapsedMs: 60_000, confidence: "acho" });
    await app.api("POST", "progress/lessons", { courseId, lessonId });
    studied.add(today());
  }

  /** Responde os cartões pendentes do dia; um em cada três sai errado. */
  async function review(max = Infinity) {
    let answered = 0;
    for (const item of (await view()).session?.items ?? []) {
      if (item.kind !== "review") continue;
      for (const { id, kind, prompt, options, status } of item.cards) {
        if (status !== "pending" || answered >= max) continue;
        const right = ++answered % 3 !== 0;
        const answer = kind === "selecao" ? { option: right ? 2 : 1, text: "" } : { text: right ? "certo, por isso" : "outra coisa" };
        await app.api("POST", "reviews/answer", { ...item.lessonRef, cardId: id, ...answer, elapsedMs: 30_000, confidence: "acho", question: { prompt, ...(options ? { options } : {}) } });
        studied.add(today());
      }
    }
    await app.api("POST", "reviews/grade");
    await check();
    return answered;
  }

  const setRoutine = async (weekdays: number[]) => {
    const { revision, routine } = await app.vault.readRoutine();
    await app.api("PUT", "routine", { revision, routine: { ...routine, slack: 1, days: weekdays.map((weekday) => ({ weekday, cue: null, time: null, minutes: 30 })) } });
  };
  const closeWeek = async ({ weekClosing }: TodayResponse) => {
    await app.api("POST", "routine/close-week", { week: weekClosing?.week, revision: weekClosing?.revision, change: { action: "keep" } });
    expect((await check()).weekClosing).toBeNull();
  };
  const mistakes = async (courseId: string) => openMistakes({
    courseId, now: now(), assessments: await app.vault.listAssessments(), lessons: SUBJECTS.map((title, i) => lesson(lessonIds[i]!, title)),
  }).map(({ id }) => id);

  // Semana 1: rotina de três dias, um Rumo com teste de 14 dias e um curso paralelo no sábado.
  await app.writeCourse("paralelo");
  await setRoutine([1, 3, 5]);
  const option = optionSample("foco", { stance: "now" });
  const rumo = await app.vault.addDirection(directionFileSample({ date: today(), researchedAt: now().toISOString(), directions: [{ ...option, experiment: { ...option.experiment, days: 14 } }, optionSample("outra")] }));
  await app.api("POST", `directions/${rumo.name}/choose`, { directionId: "foco" });
  const courseId = await vi.waitFor(async () => {
    const plan = await app.vault.readPlan();
    const course = (await app.vault.listCourses()).courses.find(({ id }) => id === plan?.currentCourse && id !== "paralelo");
    expect(course?.lessons).toHaveLength(SUBJECTS.length);
    return course!.id;
  }, 5000);
  expect((await openDay()).nextStep?.now).toMatchObject({ kind: "start_lesson", lessonRef: { courseId, lessonId: lessonIds[0] } });
  await study(courseId, lessonIds[0]!, 2);

  at(12, 9, 20);
  await openDay();
  await review();
  await study(courseId, lessonIds[1]!, 1);
  expect(await mistakes(courseId)).toEqual(["troca-ordem"]);

  at(12, 11, 23, 30);
  await openDay();
  await review();
  await study(courseId, lessonIds[2]!, 2);
  expect(await mistakes(courseId)).toEqual([]);

  at(12, 12);
  await openDay();
  await study("paralelo", lessonIds[0]!, 1);
  await checkPromise(await check());

  // Semana 2: semana cumprida; arquivar o curso paralelo tira os cartões dele do dia já montado.
  at(12, 14);
  const second = await openDay();
  expect(second.weekClosing).toMatchObject({ week: "2026-12-07", studied: 4, agreed: { total: 3, studied: 3 }, lessons: 4, fulfilled: true });
  await closeWeek(second);
  const isParallel = (shown: TodayResponse) => (shown.session?.items ?? []).some((item) => item.lessonRef.courseId === "paralelo");
  expect(isParallel(second)).toBe(true);
  await app.api("POST", "courses/paralelo/archive", { archived: true });
  await checkPromise(await check());
  await review(4);

  // Sem corretor, as respostas de texto ficam sem nota; depois a pessoa some por nove dias (17 a 25).
  at(12, 16, 21);
  await openDay();
  grading.online = false;
  await review();
  const ungraded = (await view()).ungraded ?? 0;
  expect(ungraded).toBeGreaterThan(0);
  grading.online = true;
  await app.close();

  // Volta no sábado: o teste do Rumo acabou e a semana 2 foi cumprida com a folga.
  at(12, 26, 10);
  app = await start(root);
  await app.api("POST", "courses/paralelo/archive", { archived: false });
  const back = await openDay();
  await checkRebuilt(back);
  await checkPromise(back);
  expect(back.ungraded).toBe(ungraded);
  expect(back.weekClosing).toBeNull();
  const trial = back.nextStep?.now;
  if (trial?.kind !== "close_trial") throw new Error(`esperava o fim do teste, veio ${trial?.kind}`);
  expect(trial.trial).toMatchObject({ endedOn: "2026-12-20", studied: 5, lessons: 3, total: 5 });
  await app.api("POST", `directions/${trial.trial.name}/close-trial`, { revision: trial.trial.revision, outcome: "continue" });
  const reopened = await check();
  expect(reopened.weekClosing).toMatchObject({ week: "2026-12-14", studied: 2, agreed: { total: 3, studied: 2 }, fulfilled: true });
  await closeWeek(reopened);
  expect(isParallel(reopened)).toBe(true);

  await review();
  expect((await view()).ungraded).toBe(0);
  const late = (await app.vault.listAssessments({ from: "2026-12-16", to: "2026-12-16" })).filter((a) => a.gradedAt?.startsWith("2026-12-26"));
  expect(late).toHaveLength(ungraded);
  const { cards } = await app.vault.readReviewState();
  for (const { id, item, answeredAt } of late) {
    if (item.target === "card") expect(cards[keyOf(item, item.cardId)]?.log.find((entry) => entry.assessmentId === id)?.at).toBe(answeredAt);
  }

  // Semana 4: a anterior não foi cumprida; a rotina muda no meio da semana e vale no mesmo dia.
  at(12, 28);
  const fourth = await openDay();
  expect(fourth.weekClosing).toMatchObject({ week: "2026-12-21", studied: 1, agreed: { total: 3, studied: 0 }, fulfilled: false });
  await closeWeek(fourth);
  await review(4);
  at(12, 30);
  await app.api("POST", "today/ensure");
  await setRoutine([1, 4, 5]);
  expect((await check()).studyDay).toMatchObject({ free: true, next: { date: "2026-12-31" } });

  // A revisão começa às 23h50 e termina no ano seguinte: cada resposta conta no dia em que foi dada.
  at(12, 31, 23, 50);
  await openDay();
  expect(await review(1)).toBe(1);
  at(1, 1, 0, 10);
  await openDay();
  expect(await review()).toBeGreaterThan(0);
  await study(courseId, lessonIds[3]!, 2);

  at(1, 4);
  const last = await openDay();
  expect(last.weekClosing).toMatchObject({ week: "2026-12-28", studied: 3, agreed: { total: 3, studied: 3 }, lessons: 1, fulfilled: true });
  expect(await mistakes(courseId)).toEqual([]);
  await checkRebuilt(last);
  await checkPromise(last);
}, 240_000);
