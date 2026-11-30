import { net, protocol } from "electron";
import { pathToFileURL } from "node:url";
import { contentSecurityPolicy, resolveAppFile } from "./app-files";

export const APP_URL = "app://tino/index.html";

/** Tem de rodar antes do evento `ready`. */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
}

export function handleAppProtocol(webDist: string, port: number): void {
  protocol.handle("app", async (request) => {
    const url = new URL(request.url);
    const file = url.host === "tino" ? resolveAppFile(webDist, url.pathname) : null;
    if (!file) return new Response("not found", { status: 404 });
    const response = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(response.headers);
    headers.set("content-security-policy", contentSecurityPolicy(port));
    return new Response(response.body, { status: response.status, headers });
  });
}
