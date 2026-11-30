import { join, resolve, sep } from "node:path";

/** Caminho de um arquivo do web dentro de `webDist`, ou `null` se a URL tentar sair dele. */
export function resolveAppFile(webDist: string, pathname: string): string | null {
  let relative: string;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (relative === "/" || relative === "") relative = "/index.html";
  const root = resolve(webDist);
  const full = resolve(join(root, relative));
  return full === root || full.startsWith(root + sep) ? full : null;
}

export function contentSecurityPolicy(port: number): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    `connect-src http://127.0.0.1:${port}`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}
