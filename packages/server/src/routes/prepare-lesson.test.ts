import type { Lesson, TutorPort } from "@tino/core";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../http/create-app.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createScriptedGrader } from "../testing/scripted-grader.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { lessonRoutes } from "./lesson.routes.ts";

const vaults = createTempVaults();
let running: Awaited<ReturnType<typeof startTestServer>> | null = null;
afterEach(async () => {
  await running?.close();
  running = null;
  await vaults.cleanup();
});

/** O orientador de teste grava a aula como o autor faz; `during` roda no meio da escrita. */
async function boot(during: (input: Parameters<TutorPort["prepareLesson"]>[0]) => Promise<Awaited<ReturnType<TutorPort["prepareLesson"]>> | void> = async () => {}) {
  const { vault, root } = await vaults.make();
  const serialize = createSerialQueue();
  const model = await vault.readLesson({ courseId: "exemplo", lessonId: "02-segunda" });
  if (!model.ok) throw new Error(model.error.message);
  const lesson: Lesson = { ...model.value, id: "03-terceira", title: "Terceira" };
  const tutor = createScriptedTutor({
    prepare: async (input) => {
      const early = await during(input);
      if (early) return early;
      await serialize(() => vault.writeLesson(input.courseId, { ...lesson, id: input.lessonId }));
      return { ok: true, value: null };
    },
  });
  const grader = createScriptedGrader({ verdict: "atendido" });
  running = await startTestServer((port) =>
    createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [lessonRoutes({ vault, tutor, grader, now: () => new Date(2026, 10, 30, 12), serialize })] }),
  );
  const { port } = running;
  const prepare = (lessonId = "03-terceira", courseId = "exemplo", signal?: AbortSignal) =>
    send(port, { method: "POST", path: `/api/courses/${courseId}/lessons/${lessonId}/prepare`, headers: { "content-type": "application/json" }, body: "{}", ...(signal ? { signal } : {}) });
  const dir = join(root, "cursos", "exemplo");
  return { vault, tutor, prepare, dir, lesson };
}

describe("POST /api/courses/:course/lessons/:lesson/prepare", () => {
  it("escreve a próxima aula planejada com o título do plano; repetir depois não chama o autor de novo", async () => {
    const briefs: string[] = [];
    const { vault, tutor, prepare } = await boot(async (input) => void briefs.push(input.brief));
    expect((await prepare()).status).toBe(204);
    expect((await vault.readLesson({ courseId: "exemplo", lessonId: "03-terceira" })).ok).toBe(true);
    expect((await prepare()).status).toBe(204);
    expect(tutor.prepareCalls).toBe(1);
    expect(briefs).toEqual(["Terceira"]);
  });

  it("gera uma só aula com pedidos simultâneos, e quem chega durante a escrita recebe 409", async () => {
    const finish = Promise.withResolvers<void>();
    const { tutor, prepare } = await boot(() => finish.promise);
    const clicks = [prepare(), prepare(), prepare()];
    const refused = await Promise.race(clicks);
    expect(refused.status).toBe(409);
    expect(refused.json).toMatchObject({ error: { code: "conflict", message: "A próxima aula deste estudo já está sendo preparada." } });
    finish.resolve();
    expect((await Promise.all(clicks)).map((r) => r.status).sort()).toEqual([204, 409, 409]);
    expect(tutor.prepareCalls).toBe(1);
  });

  it("responde 502 quando o autor falha, não deixa arquivo e aceita tentar de novo", async () => {
    let failures = 1;
    const { prepare, dir } = await boot(async () => (failures-- > 0 ? { ok: false, error: { kind: "timeout", message: "demorou" } } : undefined));
    const before = await readdir(dir);
    const failed = await prepare();
    expect(failed.status).toBe(502);
    expect(failed.json).toMatchObject({ error: { code: "upstream_failed", message: "demorou" } });
    expect(await readdir(dir)).toEqual(before);
    expect((await prepare()).status).toBe(204);
  });

  it("interrompe o autor quando o cliente fecha a conexão e libera o curso", async () => {
    const started = Promise.withResolvers<void>();
    let hang = true;
    const { prepare, dir } = await boot(async ({ signal }) => {
      if (!hang) return;
      hang = false;
      started.resolve();
      await new Promise<void>((resolve) => signal.addEventListener("abort", resolve, { once: true }));
      return { ok: false, error: { kind: "unknown", message: "interrompido" } };
    });
    const before = await readdir(dir);
    const client = new AbortController();
    const pending = prepare(undefined, undefined, client.signal);
    await started.promise;
    client.abort();
    await expect(pending).rejects.toThrow();
    expect(await readdir(dir)).toEqual(before);
    await vi.waitFor(async () => expect((await prepare()).status).toBe(204));
  });

  it("recusa curso ou aula que não existem e aula fora da vez, sem chamar o autor", async () => {
    const { vault, tutor, prepare } = await boot();
    expect((await prepare("03-terceira", "nada")).status).toBe(404);
    expect((await prepare("09-fora")).status).toBe(404);
    expect((await prepare("sem-numero")).status).toBe(400);
    const course = await vault.readCourse("exemplo");
    if (!course.ok) throw new Error(course.error.message);
    await vault.writeCourse({ ...course.value, outline: [...course.value.outline, { id: "04-quarta", title: "Quarta" }] });
    expect((await prepare("04-quarta")).status).toBe(409);
    expect(tutor.prepareCalls).toBe(0);
  });

  it("não escreve por cima de uma aula que o aluno deixou com erro", async () => {
    const { tutor, prepare, dir } = await boot();
    const file = join(dir, "03-terceira.md");
    await writeFile(file, "minhas anotações", "utf8");
    expect((await prepare()).status).toBe(409);
    expect(await readFile(file, "utf8")).toBe("minhas anotações");
    expect(tutor.prepareCalls).toBe(0);
  });
});
