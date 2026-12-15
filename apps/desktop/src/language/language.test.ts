import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { preferenceLanguageFile, readSavedLanguage, resolveLanguage } from "./language";

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "tino-language-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

it("a preferência salva vale mais que o idioma do Windows e os estudos existentes", () => {
  const dir = tempDir();
  const file = join(dir, "language.json");
  const vaultDir = join(dir, "vault");
  mkdirSync(vaultDir);
  writeFileSync(join(vaultDir, "perfil.md"), "x");
  writeFileSync(file, JSON.stringify({ language: "en" }));
  expect(resolveLanguage({ file, vaultDir, locale: "pt-BR" })).toBe("en");
  writeFileSync(file, JSON.stringify({ language: "pt" }));
  expect(resolveLanguage({ file, vaultDir: join(dir, "novo"), locale: "en-US" })).toBe("pt");
});

it.each([["pt-BR", "pt"], ["pt-PT", "pt"], ["pt", "pt"], ["en-US", "en"], ["es-ES", "en"]])(
  "sem preferência, instalação nova com o Windows em %s começa em %s",
  (locale, language) => {
    const dir = tempDir();
    expect(resolveLanguage({ file: join(dir, "language.json"), vaultDir: join(dir, "vault"), locale })).toBe(language);
  },
);

it("sem preferência, quem já tem estudos continua em português e uma pasta vazia conta como instalação nova", () => {
  const dir = tempDir();
  const file = join(dir, "language.json");
  const existing = join(dir, "vault");
  mkdirSync(existing);
  writeFileSync(join(existing, "perfil.md"), "x");
  expect(resolveLanguage({ file, vaultDir: existing, locale: "en-US" })).toBe("pt");

  const empty = join(dir, "empty");
  mkdirSync(empty);
  expect(resolveLanguage({ file, vaultDir: empty, locale: "en-US" })).toBe("en");
});

it.each(["{", JSON.stringify({ language: "fr" }), JSON.stringify({ language: "en", extra: 1 })])(
  "arquivo de preferência inválido (%s) cai na regra da primeira abertura",
  (content) => {
    const dir = tempDir();
    const file = join(dir, "language.json");
    writeFileSync(file, content);
    expect(readSavedLanguage(file)).toBeNull();
    expect(resolveLanguage({ file, vaultDir: join(dir, "vault"), locale: "pt-BR" })).toBe("pt");
    expect(resolveLanguage({ file, vaultDir: join(dir, "vault"), locale: "en-US" })).toBe("en");
  },
);

it("lê o mesmo language.json do servidor: flag, variável e pasta local padrão", () => {
  const dir = tempDir();
  const env = { LOCALAPPDATA: join(dir, "Local"), TINO_ENGINE_PREFERENCE_DIR: join(dir, "env") };
  expect(preferenceLanguageFile([], { LOCALAPPDATA: join(dir, "Local") }, dir)).toBe(join(dir, "Local", "Tino", "language.json"));
  expect(preferenceLanguageFile(["--tutor", "fake"], env, dir)).toBe(join(dir, "env", "language.json"));
  expect(preferenceLanguageFile(["--engine-preference-dir", join(dir, "flag"), "--hidden"], env, dir)).toBe(join(dir, "flag", "language.json"));
  expect(preferenceLanguageFile([`--engine-preference-dir=${join(dir, "joined")}`], env, dir)).toBe(join(dir, "joined", "language.json"));
  expect(preferenceLanguageFile(["--engine-preference-dir", "relativa"], env, dir)).toBe(join(dir, "relativa", "language.json"));
  expect(preferenceLanguageFile([], {}, dir)).toBe(join(homedir(), "AppData", "Local", "Tino", "language.json"));
});
