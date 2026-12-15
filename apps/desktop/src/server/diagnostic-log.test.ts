import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import { logServerState, SERVER_STATES } from "./diagnostic-log";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "tino-diagnostico-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  return { dir, file: join(dir, "server.log") };
}

it("mantém só os cinco arquivos mais recentes de até 1 MB, mesmo entre reinícios", () => {
  const { dir, file } = fixture();
  for (const state of SERVER_STATES) {
    logServerState(file, state);
    expect(readFileSync(file, "utf8")).toMatch(new RegExp(`^\\S+ ${state}\\n$`));
    truncateSync(file, 999_999);
  }
  expect(readdirSync(dir).sort()).toEqual(["server.log", "server.log.1", "server.log.2", "server.log.3", "server.log.4"]);
  SERVER_STATES.slice(-5).reverse().forEach((state, index) => {
    const path = index === 0 ? file : `${file}.${index}`;
    expect(statSync(path).size).toBeLessThanOrEqual(1_000_000);
    expect(readFileSync(path, "utf8").split("\n", 1)[0]).toMatch(new RegExp(` ${state}$`));
  });
});

it("aceita o último registro que cabe e gira antes do próximo", () => {
  const { file } = fixture();
  logServerState(file, "ready");
  truncateSync(file, 1_000_000 - statSync(file).size);
  logServerState(file, "ready");
  expect(statSync(file).size).toBe(1_000_000);
  logServerState(file, "crashed");
  expect(statSync(file + ".1").size).toBe(1_000_000);
  expect(readFileSync(file, "utf8")).toMatch(/^\S+ crashed\n$/);
});

it("não interrompe o app nem revela o caminho se a pasta não puder ser criada", () => {
  const { file } = fixture();
  writeFileSync(file, "");
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  onTestFinished(() => { warning.mockRestore(); });
  logServerState(join(file, "privado", "server.log"), "ready");
  expect(warning).toHaveBeenCalledWith("Não foi possível gravar o diagnóstico do Tino.");
});
