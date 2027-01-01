import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { backupsResponseSchema } from "@tino/core";
import { createBackups } from "@tino/vault";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../http/create-app.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { backupRoutes } from "./backup.routes.ts";

const temp = createTempVaults();
let running: Awaited<ReturnType<typeof startTestServer>> | null = null;

afterEach(async () => {
  await running?.close();
  running = null;
  await temp.cleanup();
});

async function setup() {
  const root = await temp.makePreferenceDir();
  const dir = join(await temp.makePreferenceDir(), "backups");
  await mkdir(root, { recursive: true });
  await writeFile(join(root, "perfil.md"), "bom");
  const logs: string[] = [];
  const backups = createBackups({ root, dir, now: () => new Date(2027, 0, 1, 10), log: (message) => logs.push(message) });
  await backups.ensureDaily();
  await writeFile(join(root, "perfil.md"), "estragado");
  running = await startTestServer((port) => createApp({
    port, devOrigins: false, webDist: null, log: (message) => logs.push(message),
    routers: [backupRoutes({ backups, serialize: createSerialQueue(), log: (error) => logs.push(String(error)) })],
  }));
  const { port } = running;
  return {
    root,
    logs,
    list: () => send(port, { path: "/api/backups" }),
    restore: (id: string, headers: Record<string, string> = { "content-type": "application/json" }) =>
      send(port, { method: "POST", path: `/api/backups/${id}/restore`, headers, body: "{}" }),
  };
}

describe("rotas de cópias", () => {
  it("lista as cópias e restaura a escolhida", async () => {
    const app = await setup();
    expect(backupsResponseSchema.parse((await app.list()).json)).toEqual({
      backups: [{ id: "2027-01-01", kind: "daily", date: "2027-01-01", time: null, files: 1 }],
      error: null,
    });

    expect((await app.restore("2027-01-01")).status).toBe(204);
    expect(await readFile(join(app.root, "perfil.md"), "utf8")).toBe("bom");
    expect(backupsResponseSchema.parse((await app.list()).json).backups.map((backup) => backup.kind)).toEqual(["pre_restore", "daily"]);
  });

  it("recusa id fora do formato, cópia inexistente e pedido sem JSON", async () => {
    const app = await setup();
    expect((await app.restore("..%2F..%2Fx")).status).toBe(400);
    expect((await app.restore("2026-05-05")).status).toBe(404);
    expect((await app.restore("2027-01-01", {})).status).toBe(415);
    expect(await readFile(join(app.root, "perfil.md"), "utf8")).toBe("estragado");
  });

  it("falha na restauração responde com uma frase e vai para o log", async () => {
    const app = await setup();
    // Uma pasta no lugar do arquivo: a cópia não consegue voltar.
    await rm(join(app.root, "perfil.md"));
    await mkdir(join(app.root, "perfil.md"));

    const response = await app.restore("2027-01-01");
    expect(response.status).toBe(500);
    expect(response.json).toMatchObject({ error: { code: "internal", message: expect.stringContaining("antes de restaurar") } });
    expect(app.logs.join()).toContain("perfil.md");
  });
});
