import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadDesktopConfig } from "./desktop-config";

const argv = (...rest: string[]) => ["electron.exe", "apps/desktop", ...rest];

describe("loadDesktopConfig", () => {
  it("usa a porta padrão e repassa os argumentos ao servidor sem --hidden", () => {
    const result = loadDesktopConfig(argv("--tutor", "fake", "--hidden"), {}, false);
    expect(result).toEqual({ ok: true, value: { dataDir: join(homedir(), "Documents", "Tino"), port: 47821, webUrl: null, hidden: true, serverArgs: ["--tutor", "fake"], languageFile: join(homedir(), "AppData", "Local", "Tino", "language.json") } });
  });

  it("a flag --port vale mais que TINO_PORT", () => {
    const result = loadDesktopConfig(argv("--port", "50000"), { TINO_PORT: "50001" }, false);
    expect(result.ok && result.value.port).toBe(50000);
    const fromEnv = loadDesktopConfig(argv(), { TINO_PORT: "50001" }, false);
    expect(fromEnv.ok && fromEnv.value.port).toBe(50001);
  });

  it("não repassa ao servidor as opções do Electron que vêm antes do app", () => {
    const result = loadDesktopConfig(["electron.exe", "--inspect=9333", "--remote-debugging-port=9334", "apps/desktop", "--tutor", "fake"], {}, false);
    expect(result.ok && result.value.serverArgs).toEqual(["--tutor", "fake"]);
  });

  it("recusa porta inválida", () => {
    expect(loadDesktopConfig(argv("--port", "abc"), {}, false).ok).toBe(false);
    expect(loadDesktopConfig(argv(), { TINO_PORT: "70000" }, false).ok).toBe(false);
  });

  it("aceita TINO_WEB_URL só para http local", () => {
    const ok = loadDesktopConfig(argv(), { TINO_WEB_URL: "http://localhost:5173" }, false);
    expect(ok.ok && ok.value.webUrl).toBe("http://localhost:5173");
    expect(ok.ok && ok.value.serverArgs).toEqual(["--dev-origins"]);
    const withTutor = loadDesktopConfig(argv("--tutor", "fake"), { TINO_WEB_URL: "http://localhost:5173" }, false);
    expect(withTutor.ok && withTutor.value.serverArgs).toEqual(["--tutor", "fake", "--dev-origins"]);
    expect(loadDesktopConfig(argv(), { TINO_WEB_URL: "https://example.com" }, false).ok).toBe(false);
    expect(loadDesktopConfig(argv(), { TINO_WEB_URL: "http://evil.test:5173" }, false).ok).toBe(false);
  });

  it("no app instalado, lê as opções logo depois do executável e ignora TINO_WEB_URL", () => {
    const result = loadDesktopConfig(["Tino.exe", "--hidden", "--data-dir", "D:/dados"], { TINO_WEB_URL: "http://localhost:5173" }, true);
    expect(result).toEqual({ ok: true, value: { dataDir: resolve("D:/dados"), port: 47821, webUrl: null, hidden: true, serverArgs: ["--data-dir", "D:/dados"], languageFile: join(homedir(), "AppData", "Local", "Tino", "language.json") } });
  });
  it("abre o mesmo cofre do servidor, com precedência da flag sobre o ambiente", () => {
    const env = { TINO_DATA_DIR: "estudos" };
    const fromEnv = loadDesktopConfig(argv(), env, false);
    expect(fromEnv.ok && fromEnv.value.dataDir).toBe(resolve("estudos"));
    const fromFlag = loadDesktopConfig(argv("--data-dir=outro"), env, false);
    expect(fromFlag.ok && fromFlag.value.dataDir).toBe(resolve("outro"));
  });
  it("não repassa ao servidor o --user-data-dir do perfil isolado", () => {
    const separated = loadDesktopConfig(["Tino.exe", "--user-data-dir", "C:/tmp/perfil", "--data-dir", "C:/tmp/dados"], {}, true);
    expect(separated.ok && separated.value.serverArgs).toEqual(["--data-dir", "C:/tmp/dados"]);
    const joined = loadDesktopConfig(argv("--user-data-dir=C:/tmp/perfil", "--tutor", "fake"), {}, false);
    expect(joined.ok && joined.value.serverArgs).toEqual(["--tutor", "fake"]);
  });

  // O Electron só lê a forma com "="; a casca aplica o caminho nas duas.
  it("devolve a pasta do perfil isolado nas duas formas de --user-data-dir", () => {
    for (const args of [["--user-data-dir", "C:/tmp/perfil"], ["--user-data-dir=C:/tmp/perfil"]]) {
      const result = loadDesktopConfig(["Tino.exe", ...args], {}, true);
      expect(result.ok && result.value.userDataDir).toBe(resolve("C:/tmp/perfil"));
    }
    const none = loadDesktopConfig(["Tino.exe"], {}, true);
    expect(none.ok && none.value.userDataDir).toBe(undefined);
  });

  it("recusa --user-data-dir sem caminho ou vazio, sem consumir a próxima opção", () => {
    const missing = loadDesktopConfig(["Tino.exe", "--user-data-dir", "--data-dir", "C:/tmp/dados"], {}, true);
    expect(missing).toEqual({ ok: false, message: "Falta o caminho de --user-data-dir." });
    expect(loadDesktopConfig(["Tino.exe", "--user-data-dir"], {}, true)).toEqual({ ok: false, message: "Falta o caminho de --user-data-dir." });
    expect(loadDesktopConfig(["Tino.exe", "--user-data-dir="], {}, true)).toEqual({ ok: false, message: "O caminho de --user-data-dir não pode ser vazio." });
    const empty = loadDesktopConfig(["Tino.exe", "--user-data-dir", "", "--data-dir", "C:/tmp/dados"], {}, true);
    expect(empty).toEqual({ ok: false, message: "O caminho de --user-data-dir não pode ser vazio." });
  });

  it("lê o language.json do mesmo diretório de preferências do servidor", () => {
    const fromLocal = loadDesktopConfig(argv(), { LOCALAPPDATA: "C:/Local" }, false);
    expect(fromLocal.ok && fromLocal.value.languageFile).toBe(resolve("C:/Local", "Tino", "language.json"));
    const fromEnv = loadDesktopConfig(argv(), { TINO_ENGINE_PREFERENCE_DIR: "prefs" }, false);
    expect(fromEnv.ok && fromEnv.value.languageFile).toBe(resolve("prefs", "language.json"));
    const fromFlag = loadDesktopConfig(argv("--engine-preference-dir", "flag-prefs"), {}, false);
    expect(fromFlag.ok && fromFlag.value.languageFile).toBe(resolve("flag-prefs", "language.json"));
  });

  it("isola o servidor e usa o orientador fictício no smoke empacotado", () => {
    const smokeDir = join(tmpdir(), "tino-smoke");
    const result = loadDesktopConfig(["Tino.exe", "--packaged-smoke=" + smokeDir, "--port", "50123", "--tutor", "claude"], {}, true);
    expect(result).toEqual({ ok: true, value: {
      port: 50123, webUrl: null, hidden: true, smokeDir, userDataDir: join(smokeDir, "electron"), dataDir: join(smokeDir, "vault"),
      languageFile: join(smokeDir, "preferences", "language.json"),
      serverArgs: [
        "--port", "50123", "--tutor", "fake",
        "--data-dir", join(smokeDir, "vault"),
        "--engine-preference-dir", join(smokeDir, "preferences"),
        "--log-dir", join(smokeDir, "run-logs"),
        "--index-file", join(smokeDir, "index.sqlite"),
      ],
    } });
    expect(loadDesktopConfig(argv("--packaged-smoke=" + smokeDir), {}, false).ok).toBe(false);
    expect(loadDesktopConfig(["Tino.exe", "--packaged-smoke=relative"], {}, true).ok).toBe(false);
    expect(loadDesktopConfig(["Tino.exe", "--packaged-smoke"], {}, true).ok).toBe(false);
  });
});
