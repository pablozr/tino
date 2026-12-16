import { readFile } from "node:fs/promises";
import { join } from "node:path";
import express from "express";
import { afterEach, expect, it, vi } from "vitest";
import { compose } from "../compose.ts";
import { loadConfig } from "../config/load-config.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";

const vaults = createTempVaults();
afterEach(async () => {
  vi.restoreAllMocks();
  await vaults.cleanup();
});

function simulateWindowsLanguage(locale: string) {
  const original = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (this: Intl.DateTimeFormat) {
    return { ...original.call(this), locale };
  });
}

/** Abre o servidor completo, como na primeira abertura do app, e devolve o idioma que as telas recebem. */
async function openAndReadLanguage(dataDir: string, preferenceDir: string) {
  const { port, close } = await startTestServer(() => express());
  await close();
  const config = loadConfig([
    "--port", String(port), "--data-dir", dataDir, "--tutor", "fake", "--engine-preference-dir", preferenceDir,
    "--log-dir", join(preferenceDir, "logs"), "--index-file", join(preferenceDir, "index.sqlite"), "--rebuild-index",
  ], {});
  if (!config.ok) throw new Error(config.error.message);
  const app = compose(config.value, () => {});
  try {
    await app.start();
    // A inicialização também abre o dia. Aguarde a escrita antes de fechar o cofre fictício.
    expect((await send(port, {
      path: "/api/today/ensure", method: "POST", headers: { "content-type": "application/json" }, body: "{}",
    })).status).toBe(204);
    return (await send(port, { path: "/api/language" })).json;
  } finally {
    await app.stop();
  }
}

it.each([["en-US", "en"], ["de-DE", "en"], ["pt-BR", "pt"]])("instalação nova com o Windows em %s abre em %s", async (locale, language) => {
  simulateWindowsLanguage(locale);
  const preferenceDir = await vaults.makePreferenceDir();
  expect(await openAndReadLanguage(join(preferenceDir, "Tino"), preferenceDir)).toEqual({ language });
  expect(JSON.parse(await readFile(join(preferenceDir, "language.json"), "utf8"))).toEqual({ language });
});

it("com o Windows em inglês, quem já tem estudos continua em português", async () => {
  simulateWindowsLanguage("en-US");
  const { root } = await vaults.make();
  expect(await openAndReadLanguage(root, await vaults.makePreferenceDir())).toEqual({ language: "pt" });
});

it("a instalação nova em inglês continua em inglês depois que os estudos aparecem", async () => {
  simulateWindowsLanguage("en-US");
  const preferenceDir = await vaults.makePreferenceDir();
  const { root } = await vaults.make();
  await openAndReadLanguage(join(preferenceDir, "Tino"), preferenceDir);
  expect(await openAndReadLanguage(root, preferenceDir)).toEqual({ language: "en" });
});
