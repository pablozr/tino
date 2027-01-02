import {
  askedIn,
  answerCardResponseSchema,
  assessmentId,
  boardResponseSchema,
  calibrationResponseSchema,
  chatStreamEventSchema,
  conversationResponseSchema,
  evidenceResponseSchema,
  healthResponseSchema,
  lessonResponseSchema,
  optionOrder,
  mistakesResponseSchema,
  overviewResponseSchema,
  reviewAssessmentsResponseSchema,
  savedResponseSchema,
  followUpResponseSchema,
  submitExerciseResponseSchema,
  formatCourseMarkdown,
  formatLessonMarkdown,
  parsePlanMarkdown,
  gradeReviewsResponseSchema,
  todayResponseSchema,
  trailResponseSchema,
} from "@tino/core";
import { createFileVault } from "@tino/vault";
import type { RunningTurn, Course, RecurringMistake, TutorErrorKind } from "@tino/core";
import { link, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sampleLesson, sampleSteps } from "../../../core/src/lesson/lesson.test-data.ts";
import { createApp } from "../http/create-app.ts";
import { createSseHub } from "../http/sse.ts";
import { createFakeIndex } from "../testing/fake-index.ts";
import { createScriptedGrader } from "../testing/scripted-grader.ts";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { createRunningWork } from "../queue/running-work.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createEnsureToday } from "../usecases/ensure-today.ts";
import { createGradePending } from "../usecases/grade-pending.ts";
import { boardRoutes } from "./board.routes.ts";
import { chatRoutes } from "./chat.routes.ts";
import { conversationRoutes } from "./conversation.routes.ts";
import { eventsRoutes } from "./events.routes.ts";
import { vaultHash } from "../config/load-config.ts";
import { healthRoutes } from "./health.routes.ts";
import { lessonRoutes } from "./lesson.routes.ts";
import { calibrationRoutes } from "./calibration.routes.ts";
import { evidenceRoutes } from "./evidence.routes.ts";
import { mistakesRoutes } from "./mistakes.routes.ts";
import { overviewRoutes } from "./overview.routes.ts";
import { progressRoutes } from "./progress.routes.ts";
import { studyRoutes } from "./study.routes.ts";
import { reviewRoutes } from "./review.routes.ts";
import { savedRoutes } from "./saved.routes.ts";
import { todayRoutes } from "./today.routes.ts";
import { trailRoutes } from "./trail.routes.ts";
import { createPreparations } from "../usecases/preparations.ts";

const vaults = createTempVaults();
let running: Awaited<ReturnType<typeof startTestServer>> | null = null;
let vaultRoot = "";
let fakeIndex = createFakeIndex();
let ensure = vi.fn(async () => {});
// A última resposta de revisão dispara o lote em segundo plano; ele precisa acabar antes de o vault temporário ser apagado.
let gradePending = async () => {};
let grader = createScriptedGrader({ verdict: "atendido" });
afterEach(async () => {
  try {
    await gradePending();
  } finally {
    gradePending = async () => {};
    try {
      await running?.close();
    } finally {
      running = null;
      await vaults.cleanup();
    }
  }
});

const now = () => new Date(2026, 10, 30, 12, 0, 0);
const json = { "content-type": "application/json" };
const mapped: Course = {
  id: "exemplo",
  title: "Curso de exemplo",
  goal: "Exercitar o app.",
  description: "",
  createdAt: "2026-11-01",
  outline: [
    { id: "01-primeira", title: "Primeira", minutes: 10, concepts: [{ id: "base", label: "Base" }] },
    { id: "02-segunda", title: "Segunda", minutes: 10, concepts: [{ id: "meio", label: "Meio", requires: ["base"] }] },
    { id: "03-terceira", title: "Terceira", minutes: 10, concepts: [{ id: "topo", label: "Topo", requires: ["meio"] }] },
  ],
};
const models = { session: "haiku", chat: "sonnet", research: "sonnet", author: "opus", grader: "sonnet", judge: "opus" } as const;

async function boot(
  fetchTitle: (url: string) => Promise<string | null> = async (url) => (url.includes("artigo") ? "Artigo sobre ownership" : null),
  map?: Course | { error: TutorErrorKind },
  mistakes: RecurringMistake[] = [],
  beforeMap?: () => Promise<void>,
): Promise<number> {
  const { vault, root } = await vaults.make();
  vaultRoot = root;
  const index = createFakeIndex([], mistakes);
  fakeIndex = index;
  const tutor = createScriptedTutor({ chat: [{ type: "text", text: "Olá." }], map });
  if (beforeMap) {
    const build = tutor.buildConceptMap;
    vi.spyOn(tutor, "buildConceptMap").mockImplementation(async (input) => {
      await beforeMap();
      return build(input);
    });
  }
  const serialize = createSerialQueue();
  const turns = createRunningWork<RunningTurn>();
  ensure = vi.fn(createEnsureToday({ vault, now, serialize }).ensure);
  const ensureToday = { ensure };
  const sse = createSseHub();
  grader = createScriptedGrader({ verdict: "atendido" });
  gradePending = createGradePending({ vault, grader, now, serialize });
  running = await startTestServer((port) =>
    createApp({
      port,
      devOrigins: false,
      webDist: null,
      log: () => {},
      routers: [
        healthRoutes({ tutor, index, models, startedAt: "t0", vaultHash: vaultHash(root) }),
        overviewRoutes({ vault, tutor, now }),
        todayRoutes({ vault, index, ensureToday, now, serialize, answering: () => false }),
        lessonRoutes({ vault, tutor, grader, preparations: createPreparations({ vault, tutor }), now, serialize }),
        progressRoutes({ vault, now, serialize }),
        studyRoutes({ vault, serialize }),
        trailRoutes({ vault, tutor, builds: createRunningWork(), serialize, now }),
        mistakesRoutes({ vault, index, now }),
        calibrationRoutes({ vault, now }),
        evidenceRoutes({ vault, now }),
        reviewRoutes({ vault, now, serialize, gradePending, log: () => {} }),
        boardRoutes({ vault, now }),
        savedRoutes({ vault, now, serialize, fetchTitle, log: () => {} }),
        conversationRoutes({ vault, turns, now }),
        chatRoutes({ vault, tutor, turns, now, log: () => {} }),
        eventsRoutes({ sse }),
      ],
    }),
  );
  return running.port;
}

describe("rotas", () => {
  it("GET /health traz índice e modelos, só com booleanos do ambiente", async () => {
    const port = await boot();
    const res = await send(port, { path: "/health" });
    const body = healthResponseSchema.parse(res.json);
    expect(body.index.state).toBe("ready");
    expect(body.models.chat).toBe("sonnet");
    expect(res.text).not.toContain("ANTHROPIC");
    // o cofre vai só como hash, nunca o caminho
    expect(body.vaultHash).toBe(vaultHash(vaultRoot));
    expect(res.text).not.toContain(JSON.stringify(vaultRoot).slice(1, -1));
  });

  it("GET /api/overview resume cursos e próxima aula", async () => {
    const port = await boot();
    const body = overviewResponseSchema.parse((await send(port, { path: "/api/overview" })).json);
    expect(body.profileExists).toBe(true);
    expect(body.courses[0]).toMatchObject({ id: "exemplo", done: 1, completed: ["01-primeira"], next: { id: "02-segunda" }, archived: false });
    expect(body.courses[0]?.lastActivityAt).toEqual(expect.any(String));
  });

  it("GET /api/overview conta a resposta a um cartão como atividade do estudo", async () => {
    const port = await boot();
    const answeredAt = "2026-11-29T09:00:00.000Z";
    const answer = { id: "a1", item: { target: "card", courseId: "exemplo", lessonId: "01-primeira", cardId: "c1" }, answer: { text: "resposta" }, answeredAt, elapsedMs: null, status: "pendente", score: null, option: null, criteria: [], gradedBy: null, gradedAt: null } as const;
    await createFileVault({ root: vaultRoot }).saveAssessment({ ...answer, criteria: [] });
    const body = overviewResponseSchema.parse((await send(port, { path: "/api/overview" })).json);
    expect(body.courses[0]?.lastActivityAt).toBe(answeredAt);
  });

  it("GET /api/overview conta em boardPending só o que falta decidir, sem as aulas", async () => {
    const port = await boot();
    const pending = async () => overviewResponseSchema.parse((await send(port, { path: "/api/overview" })).json).boardPending;
    expect(await pending()).toBe(0);
    await send(port, { method: "POST", path: "/api/saved", headers: json, body: '{"text":"monads em typescript"}' });
    expect(await pending()).toBe(1);
  });

  it("o contador do menu segue a tela Agora: sem a revisão de aula apagada e sem a sessão de outro dia", async () => {
    const port = await boot();
    const left = async () => overviewResponseSchema.parse((await send(port, { path: "/api/overview" })).json).todayRemaining;
    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    const before = await left();
    await rm(join(vaultRoot, "cursos", "exemplo", "01-primeira.md"));
    expect(await left()).toBe(before - 1);

    const vault = createFileVault({ root: vaultRoot });
    await vault.writeToday({ ...(await vault.readToday())!, date: "2026-11-29" });
    expect(await left()).toBe(0);
  });

  it("o contador do menu não conta o que falta de estudo arquivado", async () => {
    const port = await boot();
    const left = async () => overviewResponseSchema.parse((await send(port, { path: "/api/overview" })).json).todayRemaining;
    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    expect(await left()).toBeGreaterThan(0);
    await createFileVault({ root: vaultRoot }).writeStudies({ version: 1, archived: ["exemplo"] });
    expect(await left()).toBe(0);
  });

  it("o menu continua abrindo quando o cofre recusa o arquivo de uma aula em revisão", async () => {
    const port = await boot();
    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    const lesson = join(vaultRoot, "cursos", "exemplo", "01-primeira.md");
    await link(lesson, join(vaultRoot, "segundo-nome.md"));
    expect((await send(port, { path: "/api/overview" })).status).toBe(200);
  });

  it.each([
    { name: "recusado pelo cofre", spoil: (file: string, root: string) => link(file, join(root, "segundo-nome.md")) },
    { name: "inválido", spoil: (file: string) => writeFile(file, "sem cabeçalho") },
  ])("GET /api/today responde e o aviso lista o arquivo de aula $name", async ({ spoil }) => {
    const port = await boot();
    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    await spoil(join(vaultRoot, "cursos", "exemplo", "01-primeira.md"), vaultRoot);
    const res = await send(port, { path: "/api/today" });
    expect(res.status).toBe(200);
    const ids = todayResponseSchema.parse(res.json).session?.items.map((item) => item.id);
    expect(ids).toEqual(["lesson-1"]);
    const overview = overviewResponseSchema.parse((await send(port, { path: "/api/overview" })).json);
    expect(overview.issues.map((issue) => issue.path)).toContain("cursos/exemplo/01-primeira.md");
  });

  it("GET /api/today responde e o aviso lista o COURSE.md recusado pelo cofre", async () => {
    const port = await boot();
    await link(join(vaultRoot, "cursos", "exemplo", "COURSE.md"), join(vaultRoot, "segundo-nome.md"));
    expect((await send(port, { path: "/api/today" })).status).toBe(200);
    const overview = overviewResponseSchema.parse((await send(port, { path: "/api/overview" })).json);
    expect(overview.issues.map((issue) => issue.path)).toContain("cursos/exemplo/COURSE.md");
  });

  it("POST /api/courses/:course/archive arquiva, desarquiva e é idempotente", async () => {
    const port = await boot();
    const archive = (archived: boolean) => send(port, { method: "POST", path: "/api/courses/exemplo/archive", headers: json, body: JSON.stringify({ archived }) });
    const archivedNow = async () => overviewResponseSchema.parse((await send(port, { path: "/api/overview" })).json).courses[0]?.archived;
    expect((await archive(true)).status).toBe(204);
    expect((await archive(true)).status).toBe(204);
    expect(await archivedNow()).toBe(true);
    expect(JSON.parse(await readFile(join(vaultRoot, "estudos.json"), "utf8"))).toEqual({ version: 1, archived: ["exemplo"] });
    expect((await archive(false)).status).toBe(204);
    expect(await archivedNow()).toBe(false);
  });

  it("POST /api/courses/:course/archive responde 404 sem o curso e 400 com corpo inválido", async () => {
    const port = await boot();
    const missing = await send(port, { method: "POST", path: "/api/courses/nada/archive", headers: json, body: '{"archived":true}' });
    expect(missing.status).toBe(404);
    const bad = await send(port, { method: "POST", path: "/api/courses/exemplo/archive", headers: json, body: '{"archived":"sim"}' });
    expect(bad.status).toBe(400);
  });

  describe("PUT /api/focus", () => {
    const focus = (port: number, body: string) => send(port, { method: "PUT", path: "/api/focus", headers: json, body });
    const newCourse = async () => {
      await mkdir(join(vaultRoot, "cursos", "rust"), { recursive: true });
      await writeFile(join(vaultRoot, "cursos", "rust", "COURSE.md"), formatCourseMarkdown({ ...mapped, id: "rust", title: "Rust" }));
    };

    it("troca só o curso em foco, e o próximo passo acompanha", async () => {
      const port = await boot();
      await newCourse();
      await writeFile(join(vaultRoot, "plano.md"), "---\ncurrentCourse: exemplo\ndailyMinutes: 40\nstartedOn: 2026-11-02\nweeks: 8\n---\n\nMeu texto.\n");
      expect((await focus(port, '{"courseId":"rust"}')).status).toBe(204);
      const plan = parsePlanMarkdown(await readFile(join(vaultRoot, "plano.md"), "utf8"));
      expect(plan).toEqual({ ok: true, value: { currentCourse: "rust", dailyMinutes: 40, startedOn: "2026-11-02", weeks: 8, body: "Meu texto." } });
      const today = todayResponseSchema.parse((await send(port, { path: "/api/today" })).json);
      expect(today.nextStep?.now).toMatchObject({ kind: "prepare_lesson", lessonRef: { courseId: "rust", lessonId: "01-primeira" } });
    });

    it("cria o plano quando ele não existe", async () => {
      const port = await boot();
      await rm(join(vaultRoot, "plano.md"));
      expect((await focus(port, '{"courseId":"exemplo"}')).status).toBe(204);
      expect(parsePlanMarkdown(await readFile(join(vaultRoot, "plano.md"), "utf8"))).toEqual({ ok: true, value: { currentCourse: "exemplo", dailyMinutes: 25, body: "" } });
    });

    it("recusa corpo inválido, curso ausente, arquivado e plano ilegível, sem tocar no plano", async () => {
      const port = await boot();
      const before = await readFile(join(vaultRoot, "plano.md"), "utf8");
      expect((await focus(port, "{}")).status).toBe(400);
      expect((await focus(port, '{"courseId":"nada"}')).status).toBe(404);
      await send(port, { method: "POST", path: "/api/courses/exemplo/archive", headers: json, body: '{"archived":true}' });
      expect((await focus(port, '{"courseId":"exemplo"}')).status).toBe(409);
      expect(await readFile(join(vaultRoot, "plano.md"), "utf8")).toBe(before);

      await send(port, { method: "POST", path: "/api/courses/exemplo/archive", headers: json, body: '{"archived":false}' });
      const broken = "---\ndailyMinutes: 5\n---\n\nMeu texto.\n";
      await writeFile(join(vaultRoot, "plano.md"), broken);
      const res = await focus(port, '{"courseId":"exemplo"}');
      expect(res.status).toBe(409);
      expect(res.json).toMatchObject({ error: { code: "conflict" } });
      expect(await readFile(join(vaultRoot, "plano.md"), "utf8")).toBe(broken);
    });
  });

  it("GET /api/today não prepara a sessão", async () => {
    const port = await boot();
    const body = todayResponseSchema.parse((await send(port, { path: "/api/today" })).json);
    expect(ensure).not.toHaveBeenCalled();
    expect(body.session).toBeNull();
  });

  it("POST /api/today/ensure prepara a sessão e responde 204", async () => {
    const port = await boot();
    const res = await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    expect(res.status).toBe(204);
    expect(ensure).toHaveBeenCalledTimes(1);
    const body = todayResponseSchema.parse((await send(port, { path: "/api/today" })).json);
    expect(body.session).toMatchObject({ source: "fallback", generation: { state: "skipped" } });
    expect(body.session?.items.map((i) => i.id)).toEqual(["review-exemplo-01-primeira", "lesson-1"]);
  });

  it("GET /api/today?minutes= traz o passo curto e recusa valor inválido", async () => {
    const port = await boot();
    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    const short = todayResponseSchema.parse((await send(port, { path: "/api/today?minutes=10" })).json);
    expect(short.shortStep).toMatchObject({ kind: "review", minutes: 2, remaining: 0 });
    for (const minutes of ["0", "91", "1.5", "dez", ""]) {
      expect((await send(port, { path: `/api/today?minutes=${minutes}` })).status).toBe(400);
    }
  });

  it("POST /api/today/items/:id/status valida o corpo e grava", async () => {
    const port = await boot();
    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    const bad = await send(port, { method: "POST", path: "/api/today/items/lesson-1/status", headers: json, body: '{"status":"zzz"}' });
    expect(bad.status).toBe(400);
    const missing = await send(port, { method: "POST", path: "/api/today/items/nada/status", headers: json, body: '{"status":"done"}' });
    expect(missing.status).toBe(404);
    const ok = await send(port, { method: "POST", path: "/api/today/items/lesson-1/status", headers: json, body: '{"status":"skipped"}' });
    expect(ok.status).toBe(204);
    const after = todayResponseSchema.parse((await send(port, { path: "/api/today" })).json);
    expect(after.session?.items.find((i) => i.id === "lesson-1")?.status).toBe("skipped");
  });

  it("a aula sai sem a régua e o envio do exercício devolve a avaliação e a régua", async () => {
    const port = await boot();
    const lesson = await send(port, { path: "/api/courses/exemplo/lessons/01-primeira" });
    expect(lesson.status).toBe(200);
    expect(lesson.text).not.toContain("rubric");
    expect(lesson.text).not.toContain("Duas é a certa");
    expect(lessonResponseSchema.parse(lesson.json)).toMatchObject({ exerciseResult: null });
    expect(lessonResponseSchema.parse(lesson.json).completedAt).not.toBeNull();

    const submit = await send(port, { method: "POST", path: "/api/courses/exemplo/lessons/01-primeira/exercise", headers: json, body: '{"option":2,"text":"porque sim","elapsedMs":1200,"confidence":"acho"}' });
    const body = submitExerciseResponseSchema.parse(submit.json);
    expect(body.rubric.expectedOption).toBe(2);
    expect(body.assessment).toMatchObject({ status: "corrigida", score: 100, option: { correct: true } });
    const reopened = lessonResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/lessons/01-primeira" })).json);
    expect(reopened.exerciseResult?.assessment.id).toBe(body.assessment.id);
    expect(reopened.exerciseResult?.rubric.expectedOption).toBe(2);
    const invalid = await send(port, { method: "POST", path: "/api/courses/exemplo/lessons/01-primeira/exercise", headers: json, body: "{}" });
    expect(invalid.status).toBe(400);
  });

  it("GET da aula em passos traz a ordem das opções, igual a cada leitura; aula sem passos não traz", async () => {
    const port = await boot();
    await writeFile(join(vaultRoot, "cursos/exemplo/03-passos.md"), formatLessonMarkdown(sampleLesson({ id: "03-passos", steps: sampleSteps() })));
    const orders = async (id: string) => lessonResponseSchema.parse((await send(port, { path: `/api/courses/exemplo/lessons/${id}` })).json).stepOrders;
    const first = await orders("03-passos");
    expect(Object.keys(first ?? {})).toEqual(sampleSteps().map((step) => step.id));
    expect(await orders("03-passos")).toEqual(first);
    expect(await orders("01-primeira")).toBeUndefined();
  });

  it("POST .../steps recusa opção fora do intervalo; a resposta volta no GET da aula até a pergunta mudar", async () => {
    const port = await boot();
    const path = "/api/courses/exemplo/lessons/03-passos";
    const file = join(vaultRoot, "cursos/exemplo/03-passos.md");
    const step = sampleSteps()[1]!;
    await writeFile(file, formatLessonMarkdown(sampleLesson({ id: "03-passos", steps: [step] })));
    const answer = (move: unknown) => send(port, { method: "POST", path: `${path}/steps`, headers: json, body: JSON.stringify({ stepId: step.id, asked: askedIn(step), move }) });
    const saved = async () => lessonResponseSchema.parse((await send(port, { path })).json).stepAnswers;

    for (const option of [0, 4, 1.5, "1"]) expect((await answer({ kind: "check", option })).status).toBe(400);
    expect(await saved()).toBeUndefined();

    expect((await answer({ kind: "check", option: 2 })).json).toEqual({ check: 2 });
    expect(await saved()).toEqual({ [step.id]: { check: 2 } });

    await writeFile(file, formatLessonMarkdown(sampleLesson({ id: "03-passos", steps: [{ ...step, check: { ...step.check, question: "Outra pergunta?" } }] })));
    expect(await saved()).toBeUndefined();
  });

  it("GET da aula diz quais passos errados duas vezes já foram resolvidos", async () => {
    const port = await boot();
    const step = sampleSteps()[1]!;
    const ref = { courseId: "exemplo", lessonId: "03-passos" };
    await writeFile(join(vaultRoot, "cursos/exemplo/03-passos.md"), formatLessonMarkdown(sampleLesson({ id: ref.lessonId, steps: [step] })));
    const vault = createFileVault({ root: vaultRoot });
    const at = "2026-11-20T12:00:00.000Z";
    await vault.writeStepAnswers({ version: 1, lessons: { "exemplo/03-passos": { [step.id]: { asked: askedIn(step), check: 2, second: 2, at: { check: at, second: at } } } } });
    const settled = async () => lessonResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/lessons/03-passos" })).json).settledSteps;
    expect(await settled()).toBeUndefined();
    const later = "2026-11-22T12:00:00.000Z";
    await vault.saveAssessment({ id: "a", item: { target: "exercise", ...ref }, answer: { option: 2, text: "" }, answeredAt: later, elapsedMs: null, status: "corrigida", score: 100, option: null, criteria: [], gradedBy: { by: "core" }, gradedAt: later });
    expect(await settled()).toEqual([step.id]);
  });

  it("a aula manda a ordem das opções, a mesma ao recarregar, e a correção segue o número original", async () => {
    const port = await boot();
    const path = "/api/courses/exemplo/lessons/01-primeira";
    const file = join(vaultRoot, "cursos", "exemplo", "01-primeira.md");
    const source = await readFile(file, "utf-8");
    await writeFile(file, source.replace(/(\n +)- Duas\r?\n/, "$1- Duas$1- Três$1- Quatro\n"));
    const order = async () => lessonResponseSchema.parse((await send(port, { path })).json).optionOrder;

    const first = await order();
    expect([...first!].sort()).toEqual([1, 2, 3, 4]);
    expect(first).not.toEqual([1, 2, 3, 4]);
    expect(await order()).toEqual(first);
    const submit = await send(port, { method: "POST", path: `${path}/exercise`, headers: json, body: '{"option":2,"text":"","elapsedMs":1200,"confidence":"acho"}' });
    expect(submitExerciseResponseSchema.parse(submit.json).assessment.option).toMatchObject({ chosen: 2, correct: true });
    expect(await order()).toEqual(first);
  });

  it("a aula diz o erro de uma aula anterior que ela retoma, e só dá o nome dele depois da resposta", async () => {
    const port = await boot();
    const misconceptions = [{ option: 1, id: "troca", label: "troca uma pela outra" }];
    const base = sampleLesson();
    for (const id of ["01-primeira", "02-segunda"]) {
      const exercise = { ...base.exercise, rubric: { ...base.exercise.rubric, misconceptions } };
      await writeFile(join(vaultRoot, "cursos", "exemplo", `${id}.md`), formatLessonMarkdown(sampleLesson({ id, prerequisites: [], exercise })));
    }
    const resumes = async (id: string) => lessonResponseSchema.parse((await send(port, { path: `/api/courses/exemplo/lessons/${id}` })).json).resumes;
    // "Não sei" não chama o corretor: a nota sai só da opção.
    const answer = (id: string, option: number) => send(port, { method: "POST", path: `/api/courses/exemplo/lessons/${id}/exercise`, headers: json, body: JSON.stringify({ option, text: "", elapsedMs: 1200, confidence: "acho" }) });

    expect(await resumes("02-segunda")).toBeUndefined();
    await answer("01-primeira", 1);
    expect(await resumes("02-segunda")).toEqual({ lessonId: "01-primeira" });
    expect(await resumes("01-primeira")).toBeUndefined();
    await answer("02-segunda", 2);
    expect(await resumes("02-segunda")).toEqual({ label: "troca uma pela outra", lessonId: "01-primeira" });
  });

  it("aula que cita a ordem fica na ordem original, e exercício sem opções não manda ordem", async () => {
    const port = await boot();
    const file = join(vaultRoot, "cursos", "exemplo", "01-primeira.md");
    await writeFile(file, (await readFile(file, "utf-8")).replace(/(\n +)- Duas\r?\n/, "$1- Duas$1- Nenhuma das anteriores\n"));
    expect(lessonResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/lessons/01-primeira" })).json).optionOrder).toEqual([1, 2, 3]);
    expect(lessonResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/lessons/02-segunda" })).json).optionOrder).toBeUndefined();
  });

  it("POST .../exercise/follow-up valida o corpo, é idempotente sem pergunta e dá 409 sem resposta ao exercício", async () => {
    const port = await boot();
    const path = "/api/courses/exemplo/lessons/01-primeira/exercise/follow-up";
    const submit = await send(port, { method: "POST", path: "/api/courses/exemplo/lessons/01-primeira/exercise", headers: json, body: '{"option":2,"text":"","elapsedMs":1200,"confidence":"acho"}' });
    const submitted = submitExerciseResponseSchema.parse(submit.json);

    expect((await send(port, { method: "POST", path, headers: json, body: "{}" })).status).toBe(400);
    const skipped = await send(port, { method: "POST", path, headers: json, body: '{"skip":true}' });
    expect(skipped.status).toBe(200);
    expect(followUpResponseSchema.parse(skipped.json).assessment.id).toBe(submitted.assessment.id);
    const unanswered = await send(port, { method: "POST", path: "/api/courses/exemplo/lessons/02-segunda/exercise/follow-up", headers: json, body: '{"skip":true}' });
    expect(unanswered.status).toBe(409);
  });

  it("POST /api/reviews/answer grava a resposta do cartão, é idempotente e recusa corpo inválido ou cartão fora da sessão", async () => {
    const port = await boot();
    const body = '{"courseId":"exemplo","lessonId":"01-primeira","cardId":"check","text":"É Primeira.","elapsedMs":3000,"confidence":"acho"}';
    const send1 = () => send(port, { method: "POST", path: "/api/reviews/answer", headers: json, body });
    expect((await send1()).status).toBe(409);

    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    const first = answerCardResponseSchema.parse((await send1()).json);
    expect(first.assessment).toMatchObject({ status: "pendente", item: { target: "card", cardId: "check" } });
    expect(first.rubric.criteria).toEqual(["É Primeira."]);
    expect(answerCardResponseSchema.parse((await send1()).json).assessment.id).toBe(first.assessment.id);
    expect((await send(port, { method: "POST", path: "/api/reviews/answer", headers: json, body: "{}" })).status).toBe(400);
  });

  it("GET /api/reviews/assessments manda a ordem das opções do dia, sem a régua, e segue sem ela se a aula sumir", async () => {
    const port = await boot();
    const file = join(vaultRoot, "cursos", "exemplo", "01-primeira.md");
    const cards = `cards:
  - id: sel
    kind: selecao
    prompt: Qual vale?
    options: [Uma, Duas, Três]
    rubric:
      expectedOption: 2
      criteria: [Critério escondido]
    variant:
      prompt: Caso escondido?
      options: [Quatro, Cinco]
      rubric:
        expectedOption: 1
        criteria: [Critério escondido]
  - id: txt
    kind: texto
    prompt: Explique.
    rubric:
      criteria: [Critério escondido]
  - id: txt-b
    kind: texto
    prompt: Explique de novo.
    rubric:
      criteria: [Critério escondido]
`;
    await writeFile(file, (await readFile(file, "utf-8")).replace("check:", `${cards}check:`));
    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    const url = "/api/reviews/assessments?courseId=exemplo&lessonId=01-primeira";

    const res = await send(port, { path: url });
    const expected = optionOrder({ prompt: "Qual vale?", options: ["Uma", "Duas", "Três"], rubric: { expectedOption: 2, criteria: ["Critério escondido"] } }, "2026-11-30/exemplo/01-primeira#sel");
    expect(reviewAssessmentsResponseSchema.parse(res.json).optionOrders).toEqual({ sel: expected });
    expect(res.text).not.toContain("escondido");
    for (const path of ["/api/today", "/api/courses/exemplo/lessons/01-primeira"]) {
      const before = await send(port, { path });
      expect(before.status).toBe(200);
      expect(before.text).not.toMatch(/escondido|expectedOption|variant/);
    }

    await writeFile(file, "quebrada");
    const broken = await send(port, { path: url });
    expect(broken.status).toBe(200);
    expect(reviewAssessmentsResponseSchema.parse(broken.json).optionOrders).toEqual({});
  });

  it("GET /api/reviews/assessments devolve as avaliações dos cartões de hoje e acompanha o lote", async () => {
    const port = await boot();
    const url = "/api/reviews/assessments?courseId=exemplo&lessonId=01-primeira";
    expect((await send(port, { path: url })).status).toBe(404);
    expect((await send(port, { path: "/api/reviews/assessments" })).status).toBe(400);

    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    const answered = answerCardResponseSchema.parse(
      (await send(port, { method: "POST", path: "/api/reviews/answer", headers: json, body: '{"courseId":"exemplo","lessonId":"01-primeira","cardId":"check","text":"É Primeira.","elapsedMs":3000,"confidence":"acho"}' })).json,
    );
    const pending = reviewAssessmentsResponseSchema.parse((await send(port, { path: url })).json);
    expect(pending.assessments).toHaveLength(1);
    expect(pending.assessments[0]).toMatchObject({ id: answered.assessment.id, status: "pendente", item: { cardId: "check" } });

    await gradePending();
    const graded = reviewAssessmentsResponseSchema.parse((await send(port, { path: url })).json);
    expect(graded.assessments[0]?.status).toBe("corrigida");
    expect(graded.assessments[0]?.criteria.length).toBeGreaterThan(0);
  });

  it("resposta que o corretor não corrigiu aparece em Agora até a pessoa pedir de novo", async () => {
    const port = await boot();
    const today = async () => todayResponseSchema.parse((await send(port, { path: "/api/today" })).json);
    const grade = async () => gradeReviewsResponseSchema.parse((await send(port, { method: "POST", path: "/api/reviews/grade", headers: json, body: "{}" })).json);
    await send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    expect((await today()).ungraded).toBe(0);

    const gradeOk = grader.grade.bind(grader);
    const offline = vi.spyOn(grader, "grade").mockResolvedValue({ ok: false, error: { kind: "network", message: "sem internet" } });
    await send(port, { method: "POST", path: "/api/reviews/answer", headers: json, body: '{"courseId":"exemplo","lessonId":"01-primeira","cardId":"check","text":"É Primeira.","elapsedMs":3000,"confidence":"acho"}' });
    expect(await grade()).toEqual({ remaining: 1 });
    expect((await today()).ungraded).toBe(1);

    offline.mockImplementation(gradeOk);
    expect(await grade()).toEqual({ remaining: 0 });
    expect((await today()).ungraded).toBe(0);
  });

  it("um pedido de correção segue enquanto houver avanço, mesmo quando um lote não leva tudo", async () => {
    const port = await boot();
    const vault = createFileVault({ root: vaultRoot });
    const gradeAll = grader.grade.bind(grader);
    const oneByOne = vi.spyOn(grader, "grade").mockImplementation((input) => gradeAll({ ...input, items: input.items.slice(0, 1) }));
    for (let n = 0; n < 3; n++) {
      const answeredAt = new Date(Date.UTC(2026, 10, 1, 12, n)).toISOString();
      const item = { target: "card" as const, courseId: "exemplo", lessonId: "01-primeira", cardId: "check" };
      await vault.saveAssessment({ id: assessmentId(item, answeredAt), item, answer: { text: "É Primeira." }, answeredAt, elapsedMs: 1, status: "pendente", score: null, option: null, criteria: [], gradedBy: null, gradedAt: null });
    }
    const grade = await send(port, { method: "POST", path: "/api/reviews/grade", headers: json, body: "{}" });
    expect(gradeReviewsResponseSchema.parse(grade.json)).toEqual({ remaining: 0 });
    expect(oneByOne).toHaveBeenCalledTimes(3);
  });

  it("exercícios na frente da fila não encerram o pedido antes de chegar aos cartões", async () => {
    const port = await boot();
    const vault = createFileVault({ root: vaultRoot });
    const gradeAll = grader.grade.bind(grader);
    vi.spyOn(grader, "grade").mockImplementation((input) => gradeAll({ ...input, items: input.items.slice(0, 1) }));
    const lesson = { courseId: "exemplo", lessonId: "01-primeira" };
    const targets = [{ target: "exercise" as const, ...lesson }, { target: "exercise" as const, ...lesson }, { target: "card" as const, ...lesson, cardId: "check" }];
    for (const [n, item] of targets.entries()) {
      const answeredAt = new Date(Date.UTC(2026, 10, 1, 12, n)).toISOString();
      await vault.saveAssessment({ id: assessmentId(item, answeredAt), item, answer: { text: "É Primeira." }, answeredAt, elapsedMs: 1, status: "pendente", score: null, option: null, criteria: [], gradedBy: null, gradedAt: null });
    }
    const grade = await send(port, { method: "POST", path: "/api/reviews/grade", headers: json, body: "{}" });
    expect(gradeReviewsResponseSchema.parse(grade.json)).toEqual({ remaining: 0 });
  });

  it("aula inexistente dá 404 e id inválido dá 400", async () => {
    const port = await boot();
    expect((await send(port, { path: "/api/courses/exemplo/lessons/09-nada" })).status).toBe(404);
    expect((await send(port, { path: "/api/courses/exemplo/lessons/NADA" })).status).toBe(400);
  });

  it("POST /api/progress/lessons conclui a aula e o quadro reflete", async () => {
    const port = await boot();
    const before = boardResponseSchema.parse((await send(port, { path: "/api/board" })).json);
    expect(before.pending).toBeGreaterThan(0);
    const missing = await send(port, { method: "POST", path: "/api/progress/lessons", headers: json, body: '{"courseId":"exemplo","lessonId":"09-nada"}' });
    expect(missing.status).toBe(404);
    const done = await send(port, { method: "POST", path: "/api/progress/lessons", headers: json, body: '{"courseId":"exemplo","lessonId":"02-segunda"}' });
    expect(done.status).toBe(204);
    const after = boardResponseSchema.parse((await send(port, { path: "/api/board" })).json);
    expect(after.lanes[0]?.columns.done).toHaveLength(2);
    expect(after.lanes[0]?.accuracy).toBeNull();
    expect(after.lanes[0]?.columns.done.every((c) => c.result === null)).toBe(true);
  });

  it("GET /api/board traz guardado do vault na inbox e conta no pending", async () => {
    const port = await boot();
    const before = boardResponseSchema.parse((await send(port, { path: "/api/board" })).json);
    const item = { id: "2026-11-30-ownership", kind: "note", url: null, title: "ownership", savedAt: "2026-11-30T10:00:00.000Z", courseId: null, status: "open", resolvedAt: null, ref: null };
    await mkdir(join(vaultRoot, "entrada"), { recursive: true });
    await writeFile(join(vaultRoot, "entrada", `${item.id}.json`), JSON.stringify(item));
    const after = boardResponseSchema.parse((await send(port, { path: "/api/board" })).json);
    expect(after.inbox.map((c) => c.title)).toEqual(["ownership"]);
    expect(after.pending).toBe(before.pending + 1);
  });

  it("POST /api/saved guarda nota e link com o título buscado", async () => {
    const port = await boot();
    const note = await send(port, { method: "POST", path: "/api/saved", headers: json, body: '{"text":"monads em typescript"}' });
    expect(note.status).toBe(201);
    const saved = savedResponseSchema.parse(note.json).item;
    expect(saved.kind).toBe("note");
    expect(await readFile(join(vaultRoot, "entrada", `${saved.id}.json`), "utf8")).toContain("monads em typescript");
    const link = await send(port, { method: "POST", path: "/api/saved", headers: json, body: '{"text":"https://example.com/artigo"}' });
    expect(link.status).toBe(201);
    const linkItem = savedResponseSchema.parse(link.json).item;
    expect(linkItem).toMatchObject({ kind: "link", title: "example.com/artigo" });
    const file = join(vaultRoot, "entrada", `${linkItem.id}.json`);
    await vi.waitFor(async () => expect(await readFile(file, "utf8")).toContain("Artigo sobre ownership"), { timeout: 10_000 });
  });

  it("POST /api/saved não grava o título se o guardado foi descartado antes dele chegar", async () => {
    let deliver: (title: string) => void = () => {};
    const port = await boot(() => new Promise((resolve) => (deliver = resolve)));
    const { item } = savedResponseSchema.parse((await send(port, { method: "POST", path: "/api/saved", headers: json, body: '{"text":"https://example.com/artigo"}' })).json);
    expect((await send(port, { method: "POST", path: `/api/saved/${item.id}/discard`, headers: json, body: "{}" })).status).toBe(204);
    deliver("Artigo sobre ownership");
    await new Promise((resolve) => setTimeout(resolve, 50));
    const saved = JSON.parse(await readFile(join(vaultRoot, "entrada", `${item.id}.json`), "utf8"));
    expect(saved).toMatchObject({ status: "discarded", title: "example.com/artigo" });
  });

  it("POST /api/saved recusa texto vazio", async () => {
    const port = await boot();
    const res = await send(port, { method: "POST", path: "/api/saved", headers: json, body: '{"text":"   "}' });
    expect(res.status).toBe(400);
  });

  it("POST /api/saved/:id/discard descarta uma vez, e depois dá 409", async () => {
    const port = await boot();
    const { item } = savedResponseSchema.parse((await send(port, { method: "POST", path: "/api/saved", headers: json, body: '{"text":"ownership"}' })).json);
    const first = await send(port, { method: "POST", path: `/api/saved/${item.id}/discard`, headers: json, body: "{}" });
    expect(first.status).toBe(204);
    expect(JSON.parse(await readFile(join(vaultRoot, "entrada", `${item.id}.json`), "utf8"))).toMatchObject({ status: "discarded" });
    const board = boardResponseSchema.parse((await send(port, { path: "/api/board" })).json);
    expect(board.inbox).toHaveLength(0);
    const second = await send(port, { method: "POST", path: `/api/saved/${item.id}/discard`, headers: json, body: "{}" });
    expect(second.status).toBe(409);
  });

  it("POST /api/saved/:id/discard dá 404 para id desconhecido e 400 para id inválido", async () => {
    const port = await boot();
    expect((await send(port, { method: "POST", path: "/api/saved/2026-11-30-nada/discard", headers: json, body: "{}" })).status).toBe(404);
    expect((await send(port, { method: "POST", path: "/api/saved/Inválido/discard", headers: json, body: "{}" })).status).toBe(400);
  });

  it("POST /api/chat manda NDJSON com texto e done, e a conversa fica gravada", async () => {
    const port = await boot();
    const res = await send(port, { method: "POST", path: "/api/chat", headers: json, body: '{"message":"oi"}' });
    expect(res.status).toBe(200);
    const events = res.text.split("\n").filter(Boolean).map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
    expect(events.map((e) => e.type)).toEqual(["text", "done"]);

    const conversation = conversationResponseSchema.parse((await send(port, { path: "/api/conversation" })).json);
    expect(conversation.entries.map((e) => e.role)).toEqual(["user", "assistant"]);
  });

  it("POST /api/chat com courseId grava o chat do estudo, e o GET do estudo o devolve", async () => {
    const port = await boot();
    const res = await send(port, { method: "POST", path: "/api/chat", headers: json, body: '{"message":"oi","context":{"courseId":"exemplo"}}' });
    expect(res.status).toBe(200);
    const study = conversationResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/conversation" })).json);
    expect(study.entries.map((e) => e.role)).toEqual(["user", "assistant"]);
    const general = conversationResponseSchema.parse((await send(port, { path: "/api/conversation" })).json);
    expect(general.entries).toEqual([]);
  });

  it("recusa o estudo de um curso que não existe com 404 em JSON", async () => {
    const port = await boot();
    expect((await send(port, { path: "/api/courses/nada/conversation" })).status).toBe(404);
    const res = await send(port, { method: "POST", path: "/api/chat", headers: json, body: '{"message":"oi","context":{"courseId":"nada"}}' });
    expect(res.status).toBe(404);
    expect(res.json).toMatchObject({ error: expect.anything() });
  });

  it("POST /api/chat recusa mensagem vazia antes de abrir o stream", async () => {
    const port = await boot();
    const res = await send(port, { method: "POST", path: "/api/chat", headers: json, body: '{"message":""}' });
    expect(res.status).toBe(400);
  });

  it("GET /api/courses/:course/trail devolve a trilha e recusa curso ausente ou id inválido", async () => {
    const port = await boot();
    const trail = trailResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/trail" })).json);
    expect(trail).toMatchObject({ courseId: "exemplo", mapped: "none" });
    expect(trail.units.map((u) => u.nodes[0]?.state)).toEqual(["andamento", "liberado", "liberado"]);
    expect((await send(port, { path: "/api/courses/nada/trail" })).status).toBe(404);
    expect((await send(port, { path: "/api/courses/NADA!/trail" })).status).toBe(400);
  });

  it("GET /api/courses/:course/mistakes devolve os erros do índice e consulta os últimos 60 dias", async () => {
    const recurring: RecurringMistake[] = [
      { id: "referencia-vs-copia", label: "confunde referência com cópia", count: 3, lastAt: "2026-11-28T12:00:00.000Z", lessons: [{ courseId: "exemplo", lessonId: "01-primeira" }] },
    ];
    const port = await boot(undefined, undefined, recurring);
    const res = await send(port, { path: "/api/courses/exemplo/mistakes" });
    expect(res.status).toBe(200);
    expect(mistakesResponseSchema.parse(res.json)).toEqual({ mistakes: recurring });
    expect(fakeIndex.mistakeQueries).toEqual([{ courseId: "exemplo", since: "2026-10-01", limit: 5, minCount: 2 }]);
  });

  it("GET /api/courses/:course/mistakes recusa curso ausente", async () => {
    const port = await boot();
    expect((await send(port, { path: "/api/courses/nada/mistakes" })).status).toBe(404);
  });

  it("GET /api/courses/:course/calibration conta o erro com certeza e lista o conceito da aula", async () => {
    const port = await boot();
    await send(port, { method: "POST", path: "/api/courses/exemplo/lessons/01-primeira/exercise", headers: json, body: '{"option":1,"elapsedMs":1200,"confidence":"certeza"}' });
    const res = await send(port, { path: "/api/courses/exemplo/calibration" });
    expect(res.status).toBe(200);
    const calibration = calibrationResponseSchema.parse(res.json);
    expect(calibration.levels).toEqual([
      { confidence: "certeza", graded: 1, right: 0 },
      { confidence: "acho", graded: 0, right: 0 },
      { confidence: "chute", graded: 0, right: 0 },
    ]);
    expect(calibration.overconfident).toEqual([{ concept: "exemplo", count: 1 }]);
  });

  it("GET /api/courses/:course/calibration devolve os três níveis zerados sem avaliações e recusa curso ausente", async () => {
    const port = await boot();
    expect(calibrationResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/calibration" })).json)).toEqual({
      levels: [
        { confidence: "certeza", graded: 0, right: 0 },
        { confidence: "acho", graded: 0, right: 0 },
        { confidence: "chute", graded: 0, right: 0 },
      ],
      overconfident: [],
      delayedRecall: { graded: 0, right: 0 },
    });
    expect((await send(port, { path: "/api/courses/nada/calibration" })).status).toBe(404);
  });

  it("GET /api/courses/:course/evidence devolve a conta de cada aula e a base que a próxima pede para rever", async () => {
    const port = await boot();
    await writeFile(join(vaultRoot, "cursos", "exemplo", "COURSE.md"), formatCourseMarkdown(mapped));
    await send(port, { method: "POST", path: "/api/courses/exemplo/lessons/01-primeira/exercise", headers: json, body: '{"option":1,"elapsedMs":1200,"confidence":"certeza"}' });
    const res = await send(port, { path: "/api/courses/exemplo/evidence" });
    expect(res.status).toBe(200);
    const evidence = evidenceResponseSchema.parse(res.json);
    expect(evidence.nextLesson).toMatchObject({ lessonId: "02-segunda" });
    expect(evidence.weakBase).toMatchObject({ lessonId: "01-primeira", reason: "wrong_last", dependents: 2 });
    expect(evidence.lessons.map((l) => l.state)).toEqual(["wrong_last", "none", "none"]);
    expect(evidence.lessons[0]).toMatchObject({
      proof: { days: { have: 0, need: 2, missing: 2 }, spaced: { have: 0, need: 1, missing: 1, minDays: 7 } },
      answers: [{ at: now().toISOString(), source: "exercise", cardId: null, result: "wrong", confidence: "certeza", daysSincePrevious: null, counted: false, reason: "wrong" }],
    });
  });

  describe("o Agora e a base de Estudo apontam a mesma aula", () => {
    const wrongExercise = (port: number) =>
      send(port, { method: "POST", path: "/api/courses/exemplo/lessons/01-primeira/exercise", headers: json, body: '{"option":1,"elapsedMs":1200,"confidence":"certeza"}' });
    const ensureToday = (port: number) => send(port, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
    const read = async (port: number) => ({
      now: todayResponseSchema.parse((await send(port, { path: "/api/today" })).json).nextStep?.now,
      base: evidenceResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/evidence" })).json).weakBase,
    });

    it("com os cartões só para amanhã, os dois pedem para reler, antes e depois de montar a sessão", async () => {
      const port = await boot();
      await writeFile(join(vaultRoot, "cursos", "exemplo", "COURSE.md"), formatCourseMarkdown(mapped));
      await wrongExercise(port);
      for (const prepare of [() => Promise.resolve(), () => ensureToday(port)]) {
        await prepare();
        const { now: step, base } = await read(port);
        expect(base).toMatchObject({ lessonId: "01-primeira", action: "read", wrongAt: now().toISOString() });
        expect(step).toMatchObject({ kind: "revisit_lesson", lessonRef: { lessonId: "01-primeira" }, before: { kind: "start_lesson", lessonRef: { lessonId: "02-segunda" } } });
      }
    });

    it("com a revisão de hoje, os dois pedem a revisão; depois dela, mesmo errando, os dois liberam a aula nova", async () => {
      const port = await boot();
      await writeFile(join(vaultRoot, "cursos", "exemplo", "COURSE.md"), formatCourseMarkdown(mapped));
      await ensureToday(port);
      await wrongExercise(port);
      const during = await read(port);
      expect(during.base).toMatchObject({ lessonId: "01-primeira", action: "review", mistake: null });
      expect(during.now).toMatchObject({ kind: "review", reason: { sureWrong: 1 } });

      const answer = await send(port, { method: "POST", path: "/api/reviews/answer", headers: json, body: '{"courseId":"exemplo","lessonId":"01-primeira","cardId":"check","text":"Não sei.","elapsedMs":1000,"confidence":"chute"}' });
      expect(answer.status).toBe(200);
      const after = await read(port);
      expect(after.base).toBeNull();
      expect(after.now).toMatchObject({ kind: "start_lesson", lessonRef: { lessonId: "02-segunda" } });
    });
  });

  it("GET /api/courses/:course/evidence recusa curso ausente ou id inválido", async () => {
    const port = await boot();
    expect((await send(port, { path: "/api/courses/nada/evidence" })).json).toMatchObject({ error: { code: "not_found" } });
    expect((await send(port, { path: "/api/courses/NADA!/evidence" })).status).toBe(400);
  });

  it("POST /api/courses/:course/trail/build grava o mapa, e um segundo pedido dá 409", async () => {
    const port = await boot(undefined, mapped);
    const build = () => send(port, { method: "POST", path: "/api/courses/exemplo/trail/build", headers: json, body: "{}" });
    expect((await build()).status).toBe(204);
    const trail = trailResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/trail" })).json);
    expect(trail.mapped).toBe("full");
    const saved = await readFile(join(vaultRoot, "cursos", "exemplo", "COURSE.md"), "utf8");
    expect(saved).toContain("id: meio");
    expect((await build()).status).toBe(409);
  });

  it("POST /api/courses/:course/trail/build responde 502 upstream_failed quando o orientador falha e 404 sem o curso", async () => {
    const port = await boot(undefined, { error: "timeout" });
    const res = await send(port, { method: "POST", path: "/api/courses/exemplo/trail/build", headers: json, body: "{}" });
    expect(res.status).toBe(502);
    expect(res.json).toMatchObject({ error: { code: "upstream_failed" } });
    expect((await send(port, { method: "POST", path: "/api/courses/nada/trail/build", headers: json, body: "{}" })).status).toBe(404);
  });

  it("recusa uma segunda montagem em andamento e preserva uma mudança feita no plano", async () => {
    const started = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    const port = await boot(undefined, mapped, [], async () => {
      started.resolve();
      await finish.promise;
    });
    const build = () => send(port, { method: "POST", path: "/api/courses/exemplo/trail/build", headers: json, body: "{}" });
    const pending = build();
    const coursePath = join(vaultRoot, "cursos", "exemplo", "COURSE.md");
    let edited = "";
    try {
      await Promise.race([started.promise, pending.then(() => {
        throw new Error("A montagem terminou antes de consultar o orientador.");
      })]);
      const overlap = await build();
      expect(overlap.status).toBe(409);
      expect(overlap.json).toMatchObject({ error: { message: "O mapa deste curso já está sendo montado." } });
      edited = (await readFile(coursePath, "utf8")).replace("title: Primeira", "title: Primeira revisada");
      expect(edited).toContain("title: Primeira revisada");
      await writeFile(coursePath, edited, "utf8");
    } finally {
      finish.resolve();
      await pending.catch(() => {});
    }
    const stale = await pending;
    expect(stale.status).toBe(409);
    expect(stale.json).toMatchObject({ error: { message: "O plano mudou enquanto o mapa era montado. Tente de novo." } });
    expect(await readFile(coursePath, "utf8")).toBe(edited);
    expect((await build()).status).toBe(204);
  });
});
