import { chmod, link, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { backupsResponseSchema } from "@tino/core";
import { RestoreError, createBackups } from "@tino/vault";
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

async function setup(override: Partial<ReturnType<typeof createBackups>> = {}, ensure: (root: string) => Promise<void> = () => Promise.resolve()) {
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
    routers: [backupRoutes({ backups: { ...backups, ...override }, serialize: createSerialQueue(), ensureToday: { ensure: () => ensure(root) }, log: (error) => logs.push(String(error)) })],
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
      pendingBefore: null,
    });

    expect((await app.restore("2027-01-01")).status).toBe(204);
    expect(await readFile(join(app.root, "perfil.md"), "utf8")).toBe("bom");
    expect(backupsResponseSchema.parse((await app.list()).json).backups.map((backup) => backup.kind)).toEqual(["pre_restore", "daily"]);
  });

  it("monta o dia com os estudos restaurados, e a falha disso não desfaz a restauração", async () => {
    const seen: string[] = [];
    const app = await setup({}, async (root) => {
      seen.push(await readFile(join(root, "perfil.md"), "utf8"));
      throw new Error("dia não montado");
    });
    expect((await app.restore("2027-01-01")).status).toBe(204);
    expect(seen).toEqual(["bom"]);
    expect(app.logs.join()).toContain("dia não montado");
  });

  it("recusa id fora do formato, cópia inexistente e pedido sem JSON", async () => {
    const app = await setup();
    expect((await app.restore("..%2F..%2Fx")).status).toBe(400);
    expect((await app.restore("2026-05-05")).status).toBe(404);
    expect((await app.restore("2027-01-01", {})).status).toBe(415);
    expect(await readFile(join(app.root, "perfil.md"), "utf8")).toBe("estragado");
  });

  it("arquivo somente leitura: diz qual é e que nada mudou", async () => {
    const app = await setup();
    await chmod(join(app.root, "perfil.md"), 0o444);
    const response = await app.restore("2027-01-01");
    await chmod(join(app.root, "perfil.md"), 0o666);
    expect(response.status).toBe(409);
    expect(response.json).toMatchObject({ error: { code: "conflict", message: expect.stringMatching(/^Nada mudou .*"perfil\.md"/) } });
    expect(await readFile(join(app.root, "perfil.md"), "utf8")).toBe("estragado");
  });

  it("arquivo com link físico: o motivo dito é o link, não um bloqueio", async () => {
    const app = await setup();
    const outside = await temp.makePreferenceDir();
    await mkdir(outside, { recursive: true });
    await link(join(app.root, "perfil.md"), join(outside, "outro-nome.md"));
    const response = await app.restore("2027-01-01");
    expect(response.status).toBe(409);
    const { message } = (response.json as { error: { message: string } }).error;
    expect(message).toMatch(/^Nada mudou .*"perfil\.md".*link/);
    expect(message).not.toMatch(/bloqueado|somente leitura/);
  });

  it("depois de parar no meio, a lista diz qual cópia tem o que havia antes", async () => {
    const before = "antes-de-restaurar-2027-01-01-100000-000";
    const app = await setup({
      restore: () => Promise.reject(new RestoreError("perfil.md", true, new Error("EPERM"))),
      pendingBefore: () => before,
    });
    expect((await app.restore("2027-01-01")).json).toMatchObject({ error: { message: expect.stringMatching(/marcada "Antes da restauração que parou" é de antes da primeira tentativa.*"Antes de restaurar" mais recente/) } });
    expect(backupsResponseSchema.parse((await app.list()).json).pendingBefore).toBe(before);
  });

  it.each([
    ["no meio", new RestoreError("cursos/a/01.md", true, new Error("EPERM")), /parou no meio.*"cursos\/a\/01\.md".*restaure de novo/i],
    ["por falta de espaço", new RestoreError("perfil.md", false, Object.assign(new Error("ENOSPC"), { code: "ENOSPC" })), /^Nada mudou .*espaço em disco/],
    ["antes de começar", new Error("ENOSPC"), /^Nada mudou/],
  ])("falha %s responde com o que de fato aconteceu", async (_when, error, message) => {
    const app = await setup({ restore: () => Promise.reject(error) });
    const response = await app.restore("2027-01-01");
    expect(response.status).toBe(500);
    expect(response.json).toMatchObject({ error: { code: "internal", message: expect.stringMatching(message) } });
    expect(app.logs.join()).toContain(error.message);
  });

  it("pasta no lugar do arquivo responde com uma frase e vai para o log", async () => {
    const app = await setup();
    // Uma pasta no lugar do arquivo: a cópia não consegue voltar.
    await rm(join(app.root, "perfil.md"));
    await mkdir(join(app.root, "perfil.md"));

    const response = await app.restore("2027-01-01");
    expect(response.status).toBe(409);
    expect(response.json).toMatchObject({ error: { message: expect.stringContaining("perfil.md") } });
    expect(app.logs.join()).toContain("perfil.md");
  });
});
