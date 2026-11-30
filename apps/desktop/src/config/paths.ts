import { join, resolve } from "node:path";

/** `distDir` é a pasta compilada (`apps/desktop/dist`); o servidor e o web ficam no repositório. */
export function resolveShellPaths(distDir: string) {
  const appDir = resolve(distDir, "..");
  const repoRoot = resolve(appDir, "../..");
  return {
    webDist: join(repoRoot, "apps", "web", "dist"),
    serverEntry: join(repoRoot, "packages", "server", "src", "main.ts"),
    trayIcon: join(appDir, "assets", "tray.png"),
  };
}
