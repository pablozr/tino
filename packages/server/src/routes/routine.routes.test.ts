import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { emptyRoutine, overviewResponseSchema, routineResponseSchema } from "@tino/core";
import type { Language, Routine } from "@tino/core";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../http/create-app.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { overviewRoutes } from "./overview.routes.ts";
import { routineRoutes } from "./routine.routes.ts";

const vaults = createTempVaults();
let running: Awaited<ReturnType<typeof startTestServer>> | null = null;
afterEach(async () => {
  await running?.close();
  running = null;
  await vaults.cleanup();
});

const routine: Routine = {
  version: 1,
  days: [{ weekday: 1, cue: "Depois do jantar", time: "19:30", minutes: 25 }, { weekday: 6, cue: null, time: null, minutes: 60 }],
  slack: 1,
  closedWeek: "2026-12-28",
};

async function boot(language: Language = "pt") {
  const { vault, root } = await vaults.make();
  const preference = { current: async () => language };
  const tutor = createScriptedTutor({ session: { rationale: "", items: [] }, chat: [] });
  running = await startTestServer((port) => createApp({
    port, devOrigins: false, webDist: null, log: () => {},
    routers: [
      routineRoutes({ vault, serialize: createSerialQueue(), language: preference }),
      overviewRoutes({ vault, tutor, now: () => new Date(2027, 0, 1), language: preference }),
    ],
  }));
  const { port } = running;
  return {
    file: join(root, "rotina.json"),
    root,
    port,
    get: async () => routineResponseSchema.parse((await send(port, { path: "/api/routine" })).json),
    put: (body: unknown) => send(port, { method: "PUT", path: "/api/routine", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  };
}

describe("/api/routine", () => {
  it("começa vazia e devolve o que foi gravado, pronta para a próxima edição", async () => {
    const { get, put } = await boot();
    expect(await get()).toEqual({ routine: emptyRoutine(), revision: null, issue: null });

    const first = await put({ routine, revision: null });
    expect(first.status).toBe(200);
    const saved = routineResponseSchema.parse(first.json);
    expect(saved).toEqual({ routine, revision: expect.any(String), issue: null });
    expect(await get()).toEqual(saved);
    expect((await put({ routine: emptyRoutine(), revision: saved.revision })).status).toBe(200);
  });

  it("responde 400 a uma rotina inválida ou sem revision, sem criar arquivo", async () => {
    const { put, root } = await boot();
    const before = await readdir(root);
    for (const body of [{ routine: { ...routine, slack: 2 }, revision: null }, { routine }, {}]) {
      const res = await put(body);
      expect(res.status).toBe(400);
      expect(res.json).toMatchObject({ error: { code: "invalid_input" } });
    }
    expect(await readdir(root)).toEqual(before);
  });

  it.each([["pt", "O arquivo rotina.json tem um erro"], ["en", "The rotina.json file has an error"]] as const)("responde 409 (%s) com o arquivo inválido e não toca nele", async (language, message) => {
    const { get, put, file } = await boot(language);
    await writeFile(file, "{ quebrado");
    expect(await get()).toMatchObject({ routine: emptyRoutine(), revision: null, issue: { path: "rotina.json" } });
    const res = await put({ routine, revision: null });
    expect(res.status).toBe(409);
    expect(res.json).toMatchObject({ error: { code: "conflict", message: expect.stringContaining(message) } });
    expect(await readFile(file, "utf8")).toBe("{ quebrado");
  });

  it("responde 409 quando o arquivo foi editado à mão depois da leitura", async () => {
    const { get, put, file } = await boot();
    await put({ routine, revision: null });
    const { revision } = await get();
    const edited = JSON.stringify({ ...routine, slack: 0 });
    await writeFile(file, edited);
    const res = await put({ routine, revision });
    expect(res.status).toBe(409);
    expect(res.json).toMatchObject({ error: { code: "conflict", message: expect.stringContaining("mudou") } });
    expect(await readFile(file, "utf8")).toBe(edited);
  });

  it("de duas gravações simultâneas da mesma leitura, só uma vale", async () => {
    const { put } = await boot();
    const results = await Promise.all([put({ routine, revision: null }), put({ routine: emptyRoutine(), revision: null })]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  it("o arquivo inválido aparece nos avisos da visão geral", async () => {
    const { port, file } = await boot();
    await writeFile(file, "{");
    const overview = overviewResponseSchema.parse((await send(port, { path: "/api/overview" })).json);
    expect(overview.issues).toContainEqual({ path: "rotina.json", message: expect.stringContaining("rotina.json inválido") });
  });
});
