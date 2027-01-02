import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { directionsResponseSchema } from "@tino/core";
import type { DirectionResearch, TutorPort } from "@tino/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { briefSample, directionFileSample, optionSample, sourceSample } from "../../../core/src/direction/direction.test-data.ts";
import { createApp } from "../http/create-app.ts";
import { createRunningWork } from "../queue/running-work.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createPreparations } from "../usecases/preparations.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { directionRoutes } from "./direction.routes.ts";

const vaults = createTempVaults();
let running: Awaited<ReturnType<typeof startTestServer>> | null = null;
let writing: ReturnType<typeof createPreparations> | null = null;
afterEach(async () => {
  await running?.close();
  running = null;
  // A aula 1 segue depois da resposta: a pasta só pode sumir quando ela parar de gravar.
  await writing?.stopAll();
  writing = null;
  await vaults.cleanup();
});

const weak = optionSample("so-moda", { sources: [sourceSample(5, { signal: "context" }), sourceSample(6, { signal: "context" })] });
const research: DirectionResearch = { directions: [optionSample("avaliar", { stance: "now" }), weak], ignore: [], changes: [] };

async function boot(script: { now?: () => Date;  research?: TutorPort["researchDirection"]; course?: () => Promise<Awaited<ReturnType<TutorPort["createCourse"]>> | void>; lesson?: () => Promise<void> } = {}) {
  const { vault, root } = await vaults.make();
  const serialize = createSerialQueue();
  const courses: { courseId: string; brief: string }[] = [];
  const lessons: string[] = [];
  const tutor = createScriptedTutor({
    research: script.research ?? (async () => ({ ok: true, value: research })),
    course: async ({ courseId, brief }) => {
      courses.push({ courseId, brief });
      const early = await script.course?.();
      if (early) return early;
      const model = await vault.readCourse("exemplo");
      if (!model.ok) throw new Error(model.error.message);
      // Como o curso recém-criado: as duas primeiras do plano, ainda sem aula escrita.
      await serialize(() => vault.writeCourse({ ...model.value, id: courseId, title: "Avaliar" }));
      return { ok: true, value: null };
    },
    prepare: async ({ courseId, lessonId }) => {
      lessons.push(`${courseId}/${lessonId}`);
      await script.lesson?.();
      const model = await vault.readLesson({ courseId: "exemplo", lessonId: "01-primeira" });
      if (!model.ok) throw new Error(model.error.message);
      await serialize(() => vault.writeLesson(courseId, { ...model.value, id: lessonId }));
      return { ok: true, value: null };
    },
  });
  const preparations = createPreparations({ vault, tutor });
  writing = preparations;
  running = await startTestServer((port) =>
    createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [directionRoutes({ vault, tutor, runs: createRunningWork(), preparations, log: () => {}, now: script.now ?? (() => new Date("2026-12-31T12:00:00.000Z")), serialize })] }),
  );
  const { port } = running;
  const post = (path: string, body: object, signal?: AbortSignal) =>
    send(port, { method: "POST", path, headers: { "content-type": "application/json" }, body: JSON.stringify(body), ...(signal ? { signal } : {}) });
  const ask = (over: object = {}, signal?: AbortSignal) => post("/api/directions/research", { brief: briefSample(), review: null, ...over }, signal);
  const view = async () => directionsResponseSchema.parse((await send(port, { path: "/api/directions" })).json);
  const files = () => readdir(join(root, "rumos")).catch(() => []);
  return { vault, root, tutor, courses, lessons, preparations, post, ask, view, files };
}

const NAME = "2026-12-31-direcao-avaliar";
const choose = (post: Awaited<ReturnType<typeof boot>>["post"], directionId = "avaliar", name = NAME) => post(`/api/directions/${name}/choose`, { directionId });

describe("rumo: pesquisa", () => {
  it("cofre sem rumos responde vazio, com o perfil e a rotina para a pessoa não repetir", async () => {
    const { view, vault, files } = await boot();
    await vault.writeProfile({ updatedAt: "2026-12-01", body: "Trabalho com web." });
    await vault.writeRoutine({ version: 1, days: [{ weekday: 1, cue: null, time: null, minutes: 30 }, { weekday: 3, cue: null, time: null, minutes: 20 }], slack: 0, closedWeek: null }, null);
    expect(await view()).toEqual({ latest: null, current: null, issues: [], profile: "Trabalho com web.", weeklyMinutes: 50, suggestedDays: [] });
    expect(await files()).toEqual([]);
  });

  it("grava o resultado e mostra a força calculada", async () => {
    const { ask, view, files } = await boot();
    expect((await ask()).status).toBe(204);
    expect(await files()).toEqual(["2026-12-31-direcao-avaliar.json"]);
    const { latest, current, suggestedDays } = await view();
    expect(latest).toMatchObject({ name: "2026-12-31-direcao-avaliar", strengths: { avaliar: "trial", "so-moda": "watch" }, previous: null, steps: null, trialEnd: null });
    expect(current).toBeNull();
    expect(suggestedDays.map((day) => day.weekday)).toEqual([1, 3, 5]);
  });

  it("falha e parada não gravam nada e mantêm o rumo anterior", async () => {
    const started = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<void>();
    let call = 0;
    const { ask, post, view, files, vault } = await boot({
      research: async ({ signal }) => {
        if (++call === 1) return { ok: false, error: { kind: "network", message: "sem rede" } };
        started.resolve();
        await new Promise<void>((resolve) => signal.addEventListener("abort", resolve, { once: true }));
        setTimeout(finished.resolve, 50);
        // A resposta que chega depois da parada também não vale.
        return { ok: true, value: research };
      },
    });
    await vault.addDirection(directionFileSample({ date: "2026-12-01" }));
    const before = await files();
    const failed = await ask();
    expect(failed.status).toBe(502);
    expect(failed.json).toMatchObject({ error: { message: "sem rede" } });
    expect((await view()).run).toMatchObject({ kind: "research", state: "failed", error: "sem rede", brief: briefSample() });
    expect((await post("/api/directions/dismiss", {})).status).toBe(204);
    expect((await view()).run).toBeUndefined();
    const pending = ask();
    await started.promise;
    expect((await view()).run).toMatchObject({ kind: "research", state: "running", error: null });
    expect((await post("/api/directions/stop", {})).status).toBe(204);
    await pending;
    await finished.promise;
    expect((await view()).run).toBeUndefined();
    expect(await files()).toEqual(before);
    expect((await view()).latest?.date).toBe("2026-12-01");
  });

  it("o cliente que sai não cancela: a pesquisa termina e aparece", async () => {
    const started = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    const { ask, view } = await boot({ research: async () => (started.resolve(), await finish.promise, { ok: true, value: research }) });
    const client = new AbortController();
    const pending = ask({}, client.signal);
    await started.promise;
    client.abort();
    await expect(pending).rejects.toThrow();
    expect((await view()).run).toMatchObject({ state: "running" });
    finish.resolve();
    await vi.waitFor(async () => expect((await view()).run).toBeUndefined(), 10_000);
    expect((await view()).latest?.name).toBe("2026-12-31-direcao-avaliar");
  });

  it("só uma pesquisa por vez, e resumo com e-mail é recusado sem chamar a pesquisa", async () => {
    const finish = Promise.withResolvers<void>();
    const { ask, tutor } = await boot({ research: async () => (await finish.promise, { ok: true, value: research }) });
    expect((await ask({ brief: briefSample({ work: "fale com ana@exemplo.com" }) })).status).toBe(400);
    expect(tutor.researchCalls).toBe(0);
    const clicks = [ask(), ask()];
    expect((await Promise.race(clicks)).status).toBe(409);
    finish.resolve();
    expect((await Promise.all(clicks)).map((r) => r.status).sort()).toEqual([204, 409]);
    expect(tutor.researchCalls).toBe(1);
  });

  it("rever manda o rumo escolhido, e não o mais novo, e mantém a escolha", async () => {
    const seen: (string | undefined)[] = [];
    const { ask, view, vault } = await boot({ research: async ({ previous }) => (seen.push(previous?.name), { ok: true, value: { ...research, changes: [{ ...sourceSample(9), effect: "none" }] } }) });
    const chosen = await vault.addDirection(directionFileSample({ date: "2026-12-01", chosen: { directionId: "dados", at: "2026-12-01T12:00:00.000Z", courseId: "exemplo" } }));
    await vault.addDirection(directionFileSample({ date: "2026-12-10", researchedAt: "2026-12-10T12:00:00.000Z" }));
    const { name, revision } = (await view()).current ?? {};
    expect((await ask({ review: { name, revision } })).status).toBe(204);
    expect(seen).toEqual([chosen.name]);
    const { latest, current } = await view();
    expect(latest?.previous).toBe(chosen.name);
    expect(current?.name).toBe(chosen.name);
  });

  it("recusa rever um rumo que mudou depois de conferido, sem chamar a pesquisa", async () => {
    const { ask, view, vault, tutor } = await boot();
    const seen = await vault.addDirection(directionFileSample({ date: "2026-12-01" }));
    const { name, revision } = (await view()).latest ?? {};
    await vault.chooseDirection(seen.name, { directionId: "dados", at: "2026-12-02T12:00:00.000Z", courseId: "exemplo" });
    const refused = await ask({ review: { name, revision } });
    expect(refused.status).toBe(409);
    expect(refused.json).toMatchObject({ error: { message: expect.stringContaining("mudou") } });
    expect((await ask({ review: { name: "2026-12-01-apagado", revision } })).status).toBe(409);
    expect(tutor.researchCalls).toBe(0);
  });

  it("arquivo inválido aparece como problema e fica intacto", async () => {
    const { ask, view, root, vault } = await boot();
    await vault.addDirection(directionFileSample({ date: "2026-12-01" }));
    const file = join(root, "rumos", "2026-12-20-quebrado.json");
    await writeFile(file, "{ minhas notas", "utf8");
    await ask();
    expect((await view()).issues.map(({ path }) => path)).toEqual(["rumos/2026-12-20-quebrado.json"]);
    expect(await readFile(file, "utf8")).toBe("{ minhas notas");
  });
});

describe("rumo: escolher", () => {
  it("cria o curso do teste, põe em foco e diz qual é a aula 1 por escrever", async () => {
    const written = Promise.withResolvers<void>();
    const { ask, post, view, vault, courses } = await boot({ lesson: () => written.promise });
    await ask();
    expect((await choose(post)).status).toBe(204);
    expect(courses.map((c) => c.courseId)).toEqual(["avaliar-20261231120000000"]);
    for (const text of ["5", "Revise uma mudança real.", "Um parecer de uma página.", "90 minutos"]) expect(courses[0]?.brief).toContain(text);
    expect((await vault.readPlan())?.currentCourse).toBe("avaliar-20261231120000000");
    expect((await view()).current).toMatchObject({ chosen: { directionId: "avaliar" }, trialEnd: "2027-01-09", steps: { course: true, focus: true, firstLesson: { lessonId: "01-primeira" } } });
    written.resolve();
  });

  it("dois rumos do mesmo dia com a mesma direção viram dois cursos", async () => {
    let hour = 12;
    const { ask, post, view, courses } = await boot({ now: () => new Date(`2026-12-31T${hour}:00:00.000Z`) });
    await ask();
    expect((await choose(post)).status).toBe(204);
    hour = 18;
    await ask();
    expect((await choose(post, "avaliar", `${NAME}-2`)).status).toBe(204);
    expect(courses.map((c) => c.courseId)).toEqual(["avaliar-20261231120000000", "avaliar-20261231180000000"]);
    expect((await view()).current?.chosen?.courseId).toBe("avaliar-20261231180000000");
  });

  it("retoma do ponto em que parou, sem duplicar o curso", async () => {
    let failures = 1;
    const { ask, post, view, vault, tutor } = await boot({ course: async () => (failures-- > 0 ? { ok: false, error: { kind: "timeout", message: "demorou" } } : undefined) });
    await ask();
    const before = (await vault.readPlan())?.currentCourse;
    expect((await choose(post)).status).toBe(502);
    expect((await view()).current).toMatchObject({ chosen: { directionId: "avaliar" }, steps: { course: false, focus: false, firstLesson: null } });
    expect((await vault.readPlan())?.currentCourse).toBe(before);
    expect((await choose(post)).status).toBe(204);
    const at = (await view()).current?.chosen?.at;
    expect((await choose(post)).status).toBe(204);
    expect((await view()).current?.chosen?.at).toBe(at);
    expect(tutor.courseCalls).toBe(2);
    expect((await vault.listCourses()).courses.filter((course) => course.id.startsWith("avaliar"))).toHaveLength(1);
  });

  it("recusa antes de gastar: direção sem evidência, desconhecida, rumo inexistente e plano ilegível", async () => {
    const { ask, post, view, root, tutor } = await boot();
    await ask();
    expect((await choose(post, "so-moda")).status).toBe(409);
    expect((await choose(post, "nada")).status).toBe(404);
    expect((await choose(post, "avaliar", "2026-01-01-nada")).status).toBe(404);
    expect((await choose(post, "avaliar", "..%5Cplano")).status).toBe(400);
    await writeFile(join(root, "plano.md"), "---\nminutes: [\n---\nmeu plano", "utf8");
    expect((await choose(post)).status).toBe(409);
    expect(await readFile(join(root, "plano.md"), "utf8")).toContain("meu plano");
    expect((await view()).current).toBeNull();
    expect(tutor.courseCalls).toBe(0);
  });

  it("não chama o autor por cima de um curso com erro no arquivo", async () => {
    const { ask, post, vault, root, tutor } = await boot();
    await ask();
    await choose(post);
    const file = join(root, "cursos", "avaliar-20261231120000000", "COURSE.md");
    await writeFile(file, "minhas anotações", "utf8");
    expect((await choose(post)).status).toBe(409);
    expect(await readFile(file, "utf8")).toBe("minhas anotações");
    expect(tutor.courseCalls).toBe(1);
    expect((await vault.listDirections())[0]?.chosen?.directionId).toBe("avaliar");
  });
});

describe("rumo: a aula 1", () => {
  const ref = { courseId: "avaliar-20261231120000000", lessonId: "01-primeira" };

  it("começa no servidor depois da escolha, mesmo sem a tela, e não é paga duas vezes", async () => {
    const started = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    const { ask, post, vault, lessons, preparations, view } = await boot({ course: async () => (started.resolve(), await finish.promise) });
    await ask();
    const client = new AbortController();
    const pending = send(running!.port, { method: "POST", path: `/api/directions/${NAME}/choose`, headers: { "content-type": "application/json" }, body: JSON.stringify({ directionId: "avaliar" }), signal: client.signal });
    await started.promise;
    client.abort();
    await expect(pending).rejects.toThrow();
    finish.resolve();
    await vi.waitFor(async () => expect((await vault.readLesson(ref)).ok).toBe(true), 10_000);
    await vi.waitFor(() => expect(preparations.get(ref.courseId)).toBeNull());
    // Escolher de novo, com a aula pronta, não a repete.
    expect((await choose(post)).status).toBe(204);
    expect((await view()).current?.steps?.firstLesson).toBeNull();
    expect(lessons).toEqual([`${ref.courseId}/${ref.lessonId}`]);
  });

  it("já aparece em preparo quando a escolha responde, e o pedido da tela é recusado", async () => {
    const finish = Promise.withResolvers<void>();
    const { ask, post, lessons, preparations } = await boot({ lesson: () => finish.promise });
    await ask();
    expect((await choose(post)).status).toBe(204);
    expect(preparations.get(ref.courseId)).toEqual(ref);
    expect(await preparations.write(ref)).toBe(false);
    expect((await choose(post)).status).toBe(204);
    finish.resolve();
    await vi.waitFor(() => expect(preparations.get(ref.courseId)).toBeNull());
    expect(lessons).toHaveLength(1);
  });

  it("escolha cancelada não começa a aula", async () => {
    const started = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    const { ask, post, lessons } = await boot({ course: async () => (started.resolve(), await finish.promise) });
    await ask();
    const pending = choose(post);
    await started.promise;
    const stopped = post("/api/directions/stop", {});
    // A parada espera o trabalho sair; o autor só volta depois de ela chegar.
    await new Promise((resolve) => setTimeout(resolve, 50));
    finish.resolve();
    await Promise.all([stopped, pending]);
    expect(lessons).toEqual([]);
  });
});

describe("rumo: fechar o teste", () => {
  async function ended() {
    let today = "2026-12-31";
    const app = await boot({ now: () => new Date(`${today}T12:00:00.000Z`) });
    await app.ask();
    await choose(app.post);
    today = "2027-01-10";
    const close = async (over: object = {}) =>
      (await app.post(`/api/directions/${NAME}/close-trial`, { revision: (await app.view()).current?.revision, outcome: "adjust", ...over })).status;
    return { ...app, close };
  }

  it("pergunta só depois do prazo e para de perguntar quando respondido, sem mexer no resto da escolha", async () => {
    const { close, view } = await ended();
    const before = (await view()).current;
    expect(before?.trialClosing).toMatchObject({ name: NAME, revision: before?.revision, endedOn: "2027-01-09", studied: 0, lessons: 0 });
    expect(await close()).toBe(204);
    const { current } = await view();
    expect(current?.trialClosing).toBeNull();
    expect(current?.chosen).toEqual({ ...before?.chosen, closed: { at: "2027-01-10T12:00:00.000Z", outcome: "adjust" } });
    // Mudou de ideia: a resposta nova vale.
    expect(await close({ outcome: "continue" })).toBe(204);
    expect((await view()).current?.chosen?.closed?.outcome).toBe("continue");
  });

  it("recusa versão antiga, resposta desconhecida e rumo sem escolha", async () => {
    const { close, view, post, ask } = await ended();
    expect(await close({ revision: "velha" })).toBe(409);
    expect(await close({ outcome: "quit" })).toBe(400);
    expect((await post("/api/directions/2026-01-01-nada/close-trial", { revision: "x", outcome: "continue" })).status).toBe(404);
    await ask();
    const latest = (await view()).latest!;
    expect((await post(`/api/directions/${latest.name}/close-trial`, { revision: latest.revision, outcome: "continue" })).status).toBe(404);
    expect((await view()).current?.chosen).not.toHaveProperty("closed");
  });
});
