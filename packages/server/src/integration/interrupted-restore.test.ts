import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { backupsResponseSchema, overviewResponseSchema, toLocalDate } from "@tino/core";
import express from "express";
import { afterEach, expect, it, vi } from "vitest";
import { compose } from "../compose.ts";
import { loadConfig, vaultHash } from "../config/load-config.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";

const TIMEOUT = 60_000;
const vaults = createTempVaults();
const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const clean of cleanups.splice(0).reverse()) await clean();
  await vaults.cleanup();
});

const LESSONS = ["cursos/exemplo/01-primeira.md", "cursos/exemplo/02-segunda.md", "perfil.md"];

async function arrange() {
  const { root } = await vaults.make();
  const preferenceDir = await vaults.makePreferenceDir();
  const { port, close } = await startTestServer(() => express());
  await close();
  const args = [
    "--port", String(port), "--data-dir", root, "--tutor", "fake", "--engine-preference-dir", preferenceDir,
    "--log-dir", join(preferenceDir, "logs"), "--index-file", join(preferenceDir, "index.sqlite"),
  ];
  const copies = join(preferenceDir, "backups", vaultHash(root));
  const original = await Promise.all(LESSONS.map((file) => readFile(join(root, file), "utf8")));
  return {
    root, port, args, copies, original,
    current: () => Promise.all(LESSONS.map((file) => readFile(join(root, file), "utf8"))),
    spoil: () => Promise.all(LESSONS.map((file) => writeFile(join(root, file), "estragado"))),
    get: (path: string) => send(port, { path }),
    restore: (id: string) => send(port, { method: "POST", path: `/api/backups/${id}/restore`, headers: { "content-type": "application/json" }, body: "{}" }),
    async open() {
      const config = loadConfig(args, {});
      if (!config.ok) throw new Error(config.error.message);
      const app = compose(config.value, () => {});
      cleanups.push(() => app.stop());
      await app.start();
      return app;
    },
  };
}

/** Abre o servidor de verdade em outro processo, pede a restauração e mata o processo na segunda troca de arquivo. */
async function killWhileRestoring(at: Awaited<ReturnType<typeof arrange>>) {
  const hook = `
    import fsp from "node:fs/promises";
    import { syncBuiltinESMExports } from "node:module";
    const real = fsp.rename;
    let swaps = 0;
    fsp.rename = async (from, to) => {
      if (String(from).match(/\\.md\\.tmp-/) && ++swaps === 2) {
        process.stdout.write("no meio");
        await new Promise(() => {});
      }
      return real(from, to);
    };
    syncBuiltinESMExports();
  `;
  const main = fileURLToPath(new URL("../main.ts", import.meta.url));
  const child = spawn(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(hook)}`, main, ...at.args], { stdio: ["ignore", "pipe", "ignore"] });
  const exit = once(child, "exit");
  cleanups.push(async () => {
    child.kill("SIGKILL");
    await exit;
  });
  const today = toLocalDate(new Date());
  await vi.waitFor(async () => {
    expect(backupsResponseSchema.parse((await at.get("/api/backups")).json).backups[0]?.id).toBe(today);
  }, { timeout: 30_000, interval: 100 });
  await at.spoil();
  const response = at.restore(today).catch(() => null);
  await once(child.stdout, "data");
  child.kill("SIGKILL");
  await exit;
  await response;
  return today;
}

it("servidor morto no meio da restauração: ao reabrir, nenhuma resposta sai antes de ela terminar", { timeout: TIMEOUT }, async () => {
  const at = await arrange();
  await killWhileRestoring(at);
  expect(await at.current()).toContain("estragado");

  const opening = at.open();
  // O primeiro pedido que conecta, feito enquanto o servidor ainda abre.
  const first = await vi.waitFor(() => at.get("/api/overview"), { timeout: 30_000, interval: 1 });
  const atFirstAnswer = await at.current();
  await opening;
  expect(overviewResponseSchema.parse(first.json).restoreInterrupted).toBe(false);
  expect(atFirstAnswer).toEqual(at.original);
  expect((await readdir(at.root, { recursive: true })).filter((name) => name.includes(".md.tmp-"))).toEqual([]);
});

it("sem como concluir, o app abre e avisa", { timeout: TIMEOUT }, async () => {
  const at = await arrange();
  const today = await killWhileRestoring(at);
  await rm(join(at.copies, today), { recursive: true });
  const before = await at.current();

  await at.open();
  const overview = overviewResponseSchema.parse((await at.get("/api/overview")).json);
  expect(overview.restoreInterrupted).toBe(true);
  expect(await at.current()).toEqual(before);
});

it("segunda instância na mesma porta sai sem mexer nas cópias nem nos estudos", { timeout: TIMEOUT }, async () => {
  const at = await arrange();
  const other = createServer().listen(at.port, "127.0.0.1");
  await once(other, "listening");
  cleanups.push(() => new Promise((done) => other.close(done)));
  const before = await readdir(at.root, { recursive: true });

  await expect(at.open()).rejects.toMatchObject({ code: "EADDRINUSE" });
  await cleanups.pop()?.();
  expect(existsSync(at.copies)).toBe(false);
  expect(await readdir(at.root, { recursive: true })).toEqual(before);
});

it("desligar espera a restauração em andamento", { timeout: TIMEOUT }, async () => {
  const at = await arrange();
  const app = await at.open();
  const today = toLocalDate(new Date());
  await vi.waitFor(async () => {
    expect(backupsResponseSchema.parse((await at.get("/api/backups")).json).backups[0]?.id).toBe(today);
  }, { timeout: 30_000 });
  await at.spoil();
  const response = at.restore(today).catch(() => null);
  await vi.waitFor(() => expect(existsSync(join(at.copies, "restauracao.json"))).toBe(true), { timeout: 10_000, interval: 1 });
  await app.stop();
  expect(existsSync(join(at.copies, "restauracao.json"))).toBe(false);
  expect(await at.current()).toEqual(at.original);
  await response;
});
