import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { quitTimeoutDetails, writeSmokeCommand } from "./smoke-installer-command.ts";

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "tino-smoke-command-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("grava o comando inteiro pelo nome final e não deixa temporário para trás", async (t) => {
  const dir = tempDir(t);
  await writeSmokeCommand(dir, "check");
  assert.equal(readFileSync(join(dir, "update-smoke-command"), "utf8"), "check");
  assert.deepEqual(readdirSync(dir), ["update-smoke-command"]);

  // Trocar por cima de um comando existente substitui o conteúdo inteiro sem sobra temporária.
  await writeSmokeCommand(dir, "quit");
  assert.equal(readFileSync(join(dir, "update-smoke-command"), "utf8"), "quit");
  assert.deepEqual(readdirSync(dir), ["update-smoke-command"]);
});

test("um leitor do nome final nunca vê arquivo vazio ou parcial enquanto o comando é trocado", async (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, "update-smoke-command"), "check");
  let reads = 0;
  let writing = true;
  const path = join(dir, "update-smoke-command");
  const reader = (async () => {
    while (writing || existsSync(path)) {
      if (existsSync(path)) {
        const text = readFileSync(path, "utf8");
        reads += 1;
        assert.ok(text === "check" || text === "quit", `leitura inesperada: ${JSON.stringify(text)}`);
        unlinkSync(path);
      }
      await new Promise((resolve) => setImmediate(resolve));
    }
  })();
  for (let index = 0; index < 40; index += 1) {
    await writeSmokeCommand(dir, index % 2 === 0 ? "quit" : "check");
  }
  writing = false;
  await reader;
  assert.ok(reads > 0);
});

test("o diagnóstico do timeout mostra se o comando sobrou, os eventos do atualizador e o fim da saída", (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, "update-events.log"), "available 0.1.1\navailable 0.1.1\n");
  writeFileSync(join(dir, "update-smoke-command"), "quit");
  const details = quitTimeoutDetails(dir, "linha antiga\nfalha recente");
  assert.match(details, /Tino did not close after quit\./);
  assert.match(details, /update-smoke-command still present: true/);
  assert.match(details, /Updater events:\navailable 0\.1\.1\navailable 0\.1\.1/);
  assert.match(details, /Output tail:\nlinha antiga\nfalha recente/);

  rmSync(join(dir, "update-smoke-command"));
  const withoutFiles = quitTimeoutDetails(tempDir(t), "saida");
  assert.match(withoutFiles, /update-smoke-command still present: false/);
  assert.match(withoutFiles, /Updater events:\n\(empty\)/);
});
