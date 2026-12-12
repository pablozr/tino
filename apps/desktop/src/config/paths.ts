import { join, resolve } from "node:path";

/**
 * `distDir` é a pasta compilada (`apps/desktop/dist`). Em desenvolvimento o servidor e o web ficam no repositório;
 * empacotado (`resourcesPath` não nulo) ficam em `<resources>/server` e `<resources>/web`, fora do asar.
 */
export function resolveShellPaths(distDir: string, resourcesPath: string | null) {
  const appDir = resolve(distDir, "..");
  const trayIcon = join(appDir, "assets", "tray.png");
  // Ícone da janela e da barra de tarefas (card 278): o mesmo .ico do instalador.
  const windowIcon = join(appDir, "assets", "tino.ico");
  if (resourcesPath !== null) {
    return { webDist: join(resourcesPath, "web"), serverEntry: join(resourcesPath, "server", "main.mjs"), trayIcon, windowIcon };
  }
  const repoRoot = resolve(appDir, "../..");
  return {
    webDist: join(repoRoot, "apps", "web", "dist"),
    serverEntry: join(repoRoot, "packages", "server", "src", "main.ts"),
    trayIcon,
    windowIcon,
  };
}
