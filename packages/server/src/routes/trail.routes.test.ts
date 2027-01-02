import { trailResponseSchema } from "@tino/core";
import type { AbortSignalLike, Course, TutorPort } from "@tino/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../http/create-app.ts";
import { createRunningWork } from "../queue/running-work.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { trailRoutes } from "./trail.routes.ts";

const vaults = createTempVaults();
let running: Awaited<ReturnType<typeof startTestServer>> | null = null;
afterEach(async () => {
  await running?.close();
  running = null;
  await vaults.cleanup();
});

/** `during` roda no meio da montagem; sem devolver nada, o orientador entrega o mapa completo. */
async function boot(during: (signal: AbortSignalLike) => Promise<Awaited<ReturnType<TutorPort["buildConceptMap"]>> | void>) {
  const { vault } = await vaults.make();
  const found = await vault.readCourse("exemplo");
  if (!found.ok) throw new Error(found.error.message);
  const unmapped: Course = { ...found.value, outline: found.value.outline.map(({ concepts: _, ...item }) => item) };
  await vault.writeCourse(unmapped);
  const mapped: Course = { ...unmapped, outline: unmapped.outline.map((item) => ({ ...item, concepts: [{ id: item.id, label: item.title }] })) };
  const tutor = createScriptedTutor({});
  const build = vi.spyOn(tutor, "buildConceptMap").mockImplementation(async ({ signal }) => (await during(signal)) ?? { ok: true, value: mapped });
  const builds = createRunningWork<true>();
  running = await startTestServer((port) =>
    createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [trailRoutes({ vault, tutor, builds, serialize: createSerialQueue(), now: () => new Date(2026, 10, 30, 12) })] }),
  );
  const { port } = running;
  const post = (path: string, signal?: AbortSignal) =>
    send(port, { method: "POST", path: `/api/courses/exemplo/trail/${path}`, headers: { "content-type": "application/json" }, body: "{}", ...(signal ? { signal } : {}) });
  const trail = async () => trailResponseSchema.parse((await send(port, { path: "/api/courses/exemplo/trail" })).json);
  return { build, builds, post, trail };
}

/** Uma montagem que só termina quando o teste manda, ou quando é interrompida. */
function gate() {
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const during = async (signal: AbortSignalLike) => {
    started.resolve();
    signal.addEventListener("abort", () => finish.resolve());
    await finish.promise;
  };
  return { started, finish, during };
}

describe("montagem do mapa no servidor", () => {
  it("o cliente que sai não cancela: a trilha diz que está montando, recusa outra e fica pronta", async () => {
    const { started, finish, during } = gate();
    const { post, trail, build } = await boot(during);
    const client = new AbortController();
    const pending = post("build", client.signal);
    await started.promise;
    client.abort();
    await expect(pending).rejects.toThrow();
    expect((await trail()).build).toEqual({ state: "running", error: null });
    const again = await post("build");
    expect(again.status).toBe(409);
    expect(again.json).toMatchObject({ error: { message: "O mapa deste curso já está sendo montado." } });
    finish.resolve();
    await vi.waitFor(async () => expect((await trail()).mapped).toBe("full"), 10_000);
    expect((await trail()).build).toBeUndefined();
    expect(build).toHaveBeenCalledTimes(1);
  });

  it.each([
    { how: "Cancelar", stop: ({ post }: Awaited<ReturnType<typeof boot>>) => post("build/stop") },
    { how: "desligar o servidor", stop: ({ builds }: Awaited<ReturnType<typeof boot>>) => builds.stopAll() },
  ])("$how interrompe, não grava nada e não vira falha", async ({ stop }) => {
    const { started, during } = gate();
    const app = await boot(during);
    const pending = app.post("build");
    await started.promise;
    await stop(app);
    expect((await pending).status).toBe(204);
    expect(await app.trail()).toMatchObject({ mapped: "none" });
    expect((await app.trail()).build).toBeUndefined();
  });

  it("a falha espera quem volta e some ao tentar de novo", async () => {
    let failures = 1;
    const { post, trail } = await boot(async () => (failures-- > 0 ? { ok: false, error: { kind: "timeout", message: "demorou" } } : undefined));
    expect((await post("build")).status).toBe(502);
    expect((await trail()).build).toEqual({ state: "failed", error: "demorou" });
    expect((await post("build")).status).toBe(204);
    expect((await trail()).build).toBeUndefined();
  });
});
