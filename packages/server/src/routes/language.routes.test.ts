import { mkdtempDisposable } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createLanguagePreference } from "../config/language-preference.ts";
import { createApp } from "../http/create-app.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { languageRoutes } from "./language.routes.ts";

async function start(root: string, enabled: boolean) {
  const preference = createLanguagePreference({ file: join(root, "language.json"), vaultDir: join(root, "vault"), enabled });
  return startTestServer((port) => createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [languageRoutes(preference)] }));
}

const choose = (port: number, language: string) => send(port, {
  method: "POST", path: "/api/language", headers: { "content-type": "application/json" }, body: JSON.stringify({ language }),
});

it("devolve e grava o idioma, e recusa valores desconhecidos sem perder o anterior", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "tino-language-route-"));
  const server = await start(directory.path, true);
  try {
    expect((await send(server.port, { path: "/api/language" })).json).toEqual({ language: "pt" });
    const saved = await choose(server.port, "en");
    expect([saved.status, saved.json]).toEqual([200, { language: "en" }]);
    const refused = await choose(server.port, "fr");
    expect(refused.status).toBe(400);
    expect((await send(server.port, { path: "/api/language" })).json).toEqual({ language: "en" });
  } finally {
    await server.close();
  }
});

it("com a escolha desligada, responde português e não aceita troca", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "tino-language-route-"));
  const server = await start(directory.path, false);
  try {
    const refused = await choose(server.port, "en");
    expect(refused.status).toBe(404);
    expect((await send(server.port, { path: "/api/language" })).json).toEqual({ language: "pt" });
  } finally {
    await server.close();
  }
});
