import { join, resolve } from "node:path";

/**
 * `distDir` é a pasta compilada (`apps/desktop/dist`). Em desenvolvimento o servidor e o web ficam no repositório;
 * empacotado (`resourcesPath` não nulo) ficam em `<resources>/server` e `<resources>/web`, fora do asar.
 */
export function resolveShellPaths(distDir: string, resourcesPath: string | null) {
  const appDir = resolve(distDir, "..");
  const trayIcon = join(appDir, "assets", "tray.png");
  if (resourcesPath !== null) {
    return { webDist: join(resourcesPath, "web"), serverEntry: join(resourcesPath, "server", "main.mjs"), trayIcon };
  }
  const repoRoot = resolve(appDir, "../..");
  return {
    webDist: join(repoRoot, "apps", "web", "dist"),
    serverEntry: join(repoRoot, "packages", "server", "src", "main.ts"),
    trayIcon,
  };
}
