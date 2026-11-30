import { describe, expect, it } from "vitest";
import { loadDesktopConfig } from "./desktop-config";

describe("loadDesktopConfig", () => {
  it("usa a porta padrão e repassa os argumentos ao servidor sem --hidden", () => {
    const result = loadDesktopConfig(["--tutor", "fake", "--hidden"], {});
    expect(result).toEqual({ ok: true, value: { port: 47821, webUrl: null, hidden: true, serverArgs: ["--tutor", "fake"] } });
  });

  it("a flag --port vale mais que TINO_PORT", () => {
    const result = loadDesktopConfig(["--port", "50000"], { TINO_PORT: "50001" });
    expect(result.ok && result.value.port).toBe(50000);
    const fromEnv = loadDesktopConfig([], { TINO_PORT: "50001" });
    expect(fromEnv.ok && fromEnv.value.port).toBe(50001);
  });

  it("recusa porta inválida", () => {
    expect(loadDesktopConfig(["--port", "abc"], {}).ok).toBe(false);
    expect(loadDesktopConfig([], { TINO_PORT: "70000" }).ok).toBe(false);
  });

  it("aceita TINO_WEB_URL só para http local", () => {
    const ok = loadDesktopConfig([], { TINO_WEB_URL: "http://localhost:5173" });
    expect(ok.ok && ok.value.webUrl).toBe("http://localhost:5173");
    expect(loadDesktopConfig([], { TINO_WEB_URL: "https://example.com" }).ok).toBe(false);
    expect(loadDesktopConfig([], { TINO_WEB_URL: "http://evil.test:5173" }).ok).toBe(false);
  });
});
