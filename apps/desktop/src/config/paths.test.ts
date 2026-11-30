import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveShellPaths } from "./paths";

describe("resolveShellPaths", () => {
  it("deriva tudo da pasta compilada", () => {
    const root = join("C:", "repo");
    const paths = resolveShellPaths(join(root, "apps", "desktop", "dist"));
    expect(paths.webDist).toBe(join(root, "apps", "web", "dist"));
    expect(paths.serverEntry).toBe(join(root, "packages", "server", "src", "main.ts"));
    expect(paths.trayIcon).toBe(join(root, "apps", "desktop", "assets", "tray.png"));
  });
});
