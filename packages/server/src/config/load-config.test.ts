import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "./load-config.ts";

const cwd = resolve("/work");

function load(argv: string[], env: Record<string, string> = {}) {
  const result = loadConfig(argv, { LOCALAPPDATA: resolve("/local"), ...env }, cwd);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("loadConfig", () => {
  it("usa os padrões sem flags nem ambiente", () => {
    const config = load([]);
    expect(config).toMatchObject({ port: 47821, tutor: "claude", parent: "none", webDist: null, rebuildIndex: false, devOrigins: false });
    expect(config.dataDir).toBe(join(homedir(), "Documents", "Tino"));
    expect(config.enginePreferenceFile).toBe(join(resolve("/local"), "Tino", "engine-preference.json"));
    expect(config.logDir).toBe(join(resolve("/local"), "Tino", "logs"));
    expect(config.indexFile).toContain(join("Tino", "index", "vault-"));
    expect(config.models.chat).toBe("claude-sonnet-5-5");
  });

  it("o ambiente vale sobre o padrão e a flag vale sobre o ambiente", () => {
    const env = { TINO_PORT: "50000", TINO_DATA_DIR: "dados-env", TINO_MODEL_CHAT: "haiku" };
    expect(load([], env)).toMatchObject({ port: 50000, dataDir: resolve(cwd, "dados-env"), models: { chat: "haiku" } });
    const config = load(["--port", "50001", "--data-dir", "dados-flag", "--model-chat", "opus"], env);
    expect(config).toMatchObject({ port: 50001, dataDir: resolve(cwd, "dados-flag"), models: { chat: "opus" } });
  });

  it("resolve caminhos relativos e liga as demais flags", () => {
    const config = load(["--web-dist", "apps/web/dist", "--index-file", ".cache/i.sqlite", "--log-dir", ".logs", "--tutor", "fake", "--parent", "stdin", "--rebuild-index", "--dev-origins"]);
    expect(config).toMatchObject({
      webDist: resolve(cwd, "apps/web/dist"),
      indexFile: resolve(cwd, ".cache/i.sqlite"),
      logDir: resolve(cwd, ".logs"),
      tutor: "fake",
      parent: "stdin",
      rebuildIndex: true,
      devOrigins: true,
    });
  });

  it("isola a preferência na pasta indicada por flag ou ambiente", () => {
    const env = { TINO_ENGINE_PREFERENCE_DIR: ".cache/preference-env" };
    const args = ["--data-dir", ".cache/vault"];
    expect(load(args, env).enginePreferenceFile).toBe(resolve(cwd, ".cache/preference-env/engine-preference.json"));
    expect(load([...args, "--engine-preference-dir", ".cache/preference-flag"], env).enginePreferenceFile)
      .toBe(resolve(cwd, ".cache/preference-flag/engine-preference.json"));
    expect(load(args, env).languageFile).toBe(resolve(cwd, ".cache/preference-env/language.json"));
  });

  it("a escolha de idioma vem ligada e só desliga com a variável própria", () => {
    expect(load([])).toMatchObject({ languageChoice: true, languageFile: join(resolve("/local"), "Tino", "language.json") });
    expect(load([], { TINO_LANGUAGE_CHOICE: "0" }).languageChoice).toBe(false);
  });

  it("a escolha no chat vem ligada e só desliga com a mesma variável da interface", () => {
    expect(load([]).enginePicker).toBe(true);
    expect(load([], { VITE_TINO_ENGINE_PICKER: "0" }).enginePicker).toBe(false);
  });

  it("o arquivo do índice muda com a pasta de dados", () => {
    expect(load(["--data-dir", "a"]).indexFile).not.toBe(load(["--data-dir", "b"]).indexFile);
  });

  it("recusa modelo, porta, tutor e flag inválidos", () => {
    expect(loadConfig(["--model-chat", "gpt-9"], {}, cwd).ok).toBe(false);
    expect(loadConfig(["--port", "abc"], {}, cwd).ok).toBe(false);
    expect(loadConfig(["--tutor", "outro"], {}, cwd).ok).toBe(false);
    expect(loadConfig(["--nao-existe"], {}, cwd).ok).toBe(false);
  });
});
