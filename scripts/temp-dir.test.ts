import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { removeTempDir, withTempDir } from "./temp-dir.ts";

const fastRetries = { maxRetries: 2, retryDelay: 50 };
const busyCodes = ["EBUSY", "EPERM", "EACCES"];

// No Windows uma pasta que é o diretório atual de outro processo não pode ser apagada: é o arquivo preso do ensaio.
async function holdDir(t: TestContext, dir: string) {
  const child = spawn(process.execPath, ["-e", "process.send('ready'); setInterval(() => {}, 1000)"], {
    cwd: dir, stdio: ["ignore", "ignore", "ignore", "ipc"], windowsHide: true,
  });
  await new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("message", (message) => {
      if (message === "ready") resolve();
      else reject(new Error("Processo auxiliar inesperado: " + String(message)));
    });
  });
  const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
  let released = false;
  const release = async () => {
    if (released) return;
    released = true;
    child.kill();
    await exited;
  };
  t.after(release);
  return { release };
}

test("removeTempDir espera um arquivo preso por instantes e apaga a pasta", { skip: process.platform !== "win32" }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "tino-temp-dir-"));
  await writeFile(join(dir, "preso.txt"), "x");
  const holder = await holdDir(t, dir);
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }).catch(() => {}));
  const timer = setTimeout(() => { void holder.release(); }, 300);
  t.after(() => clearTimeout(timer));
  const started = Date.now();
  await removeTempDir(dir);
  assert.equal(existsSync(dir), false);
  assert.ok(Date.now() - started >= 200, "a primeira tentativa deveria ter encontrado a pasta presa");
});

test("withTempDir apaga a pasta presa por instantes e devolve o resultado", { skip: process.platform !== "win32" }, async (t) => {
  let dir = "";
  const result = await withTempDir("tino-temp-dir-", async (created) => {
    dir = created;
    await writeFile(join(dir, "preso.txt"), "x");
    const holder = await holdDir(t, dir);
    t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }).catch(() => {}));
    setTimeout(() => { void holder.release(); }, 300);
    return "ok";
  });
  assert.equal(result, "ok");
  assert.equal(existsSync(dir), false);
});

test("withTempDir mantém o erro original do ensaio quando a limpeza também falha", { skip: process.platform !== "win32" }, async (t) => {
  let dir = "";
  const logged: string[] = [];
  const originalError = console.error;
  console.error = (...args: unknown[]) => { logged.push(args.map(String).join(" ")); };
  try {
    await assert.rejects(
      withTempDir("tino-temp-dir-", async (created) => {
        dir = created;
        await writeFile(join(dir, "preso.txt"), "x");
        const holder = await holdDir(t, dir);
        t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }).catch(() => {}));
        throw new Error("falha original do ensaio");
      }, fastRetries),
      /^Error: falha original do ensaio$/,
    );
  } finally {
    console.error = originalError;
  }
  assert.equal(existsSync(dir), true, "a pasta deveria continuar presa enquanto o processo auxiliar vive");
  assert.equal(logged.length, 1);
  assert.match(logged[0] ?? "", /Limpeza da pasta temporária .* falhou depois do erro do ensaio: .*(EBUSY|EPERM)/);
});

test("withTempDir reprova quando a pasta continua presa depois de o ensaio passar", { skip: process.platform !== "win32" }, async (t) => {
  let dir = "";
  await assert.rejects(
    withTempDir("tino-temp-dir-", async (created) => {
      dir = created;
      await writeFile(join(dir, "preso.txt"), "x");
      await holdDir(t, dir);
      t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }).catch(() => {}));
      return "ok";
    }, fastRetries),
    (error: unknown) => error instanceof Error && busyCodes.includes(String((error as NodeJS.ErrnoException).code)),
  );
  assert.equal(existsSync(dir), true);
});
