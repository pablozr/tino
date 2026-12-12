import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveShellPaths } from "./paths";

describe("resolveShellPaths", () => {
  const root = join("C:", "repo");
  const distDir = join(root, "apps", "desktop", "dist");

  it("em desenvolvimento deriva tudo da pasta compilada", () => {
    const paths = resolveShellPaths(distDir, null);
    expect(paths.webDist).toBe(join(root, "apps", "web", "dist"));
    expect(paths.serverEntry).toBe(join(root, "packages", "server", "src", "main.ts"));
    expect(paths.trayIcon).toBe(join(root, "apps", "desktop", "assets", "tray.png"));
    expect(paths.windowIcon).toBe(join(root, "apps", "desktop", "assets", "tino.ico"));
  });

  it("empacotado, servidor e web vêm de resources", () => {
    const resources = join("C:", "Tino", "resources");
    const paths = resolveShellPaths(join(resources, "app.asar", "dist"), resources);
    expect(paths.webDist).toBe(join(resources, "web"));
    expect(paths.serverEntry).toBe(join(resources, "server", "main.mjs"));
    expect(paths.trayIcon).toBe(join(resources, "app.asar", "assets", "tray.png"));
    expect(paths.windowIcon).toBe(join(resources, "app.asar", "assets", "tino.ico"));
  });
});
