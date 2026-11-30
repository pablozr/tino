import { describe, expect, it } from "vitest";
import { loadDesktopConfig } from "./desktop-config";

const argv = (...rest: string[]) => ["electron.exe", "apps/desktop", ...rest];

describe("loadDesktopConfig", () => {
  it("usa a porta padrão e repassa os argumentos ao servidor sem --hidden", () => {
    const result = loadDesktopConfig(argv("--tutor", "fake", "--hidden"), {});
    expect(result).toEqual({ ok: true, value: { port: 47821, webUrl: null, hidden: true, serverArgs: ["--tutor", "fake"] } });
  });

  it("a flag --port vale mais que TINO_PORT", () => {
    const result = loadDesktopConfig(argv("--port", "50000"), { TINO_PORT: "50001" });
    expect(result.ok && result.value.port).toBe(50000);
    const fromEnv = loadDesktopConfig(argv(), { TINO_PORT: "50001" });
    expect(fromEnv.ok && fromEnv.value.port).toBe(50001);
  });

  it("não repassa ao servidor as opções do Electron que vêm antes do app", () => {
    const result = loadDesktopConfig(["electron.exe", "--inspect=9333", "--remote-debugging-port=9334", "apps/desktop", "--tutor", "fake"], {});
    expect(result.ok && result.value.serverArgs).toEqual(["--tutor", "fake"]);
  });

  it("recusa porta inválida", () => {
    expect(loadDesktopConfig(argv("--port", "abc"), {}).ok).toBe(false);
    expect(loadDesktopConfig(argv(), { TINO_PORT: "70000" }).ok).toBe(false);
  });

  it("aceita TINO_WEB_URL só para http local", () => {
    const ok = loadDesktopConfig(argv(), { TINO_WEB_URL: "http://localhost:5173" });
    expect(ok.ok && ok.value.webUrl).toBe("http://localhost:5173");
    expect(ok.ok && ok.value.serverArgs).toEqual(["--dev-origins"]);
    const withTutor = loadDesktopConfig(argv("--tutor", "fake"), { TINO_WEB_URL: "http://localhost:5173" });
    expect(withTutor.ok && withTutor.value.serverArgs).toEqual(["--tutor", "fake", "--dev-origins"]);
    expect(loadDesktopConfig(argv(), { TINO_WEB_URL: "https://example.com" }).ok).toBe(false);
    expect(loadDesktopConfig(argv(), { TINO_WEB_URL: "http://evil.test:5173" }).ok).toBe(false);
  });
});
