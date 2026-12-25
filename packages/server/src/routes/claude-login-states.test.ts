import { enginesResponseSchema } from "@tino/core";
import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { loadConfig } from "../config/load-config.ts";
import { createEngineCatalog } from "../config/engine-catalog.ts";
import { createApp } from "../http/create-app.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { engineRoutes } from "./engine.routes.ts";

/** Card 395: com CLI falsa, o Claude passa por ausente, instalado sem login e conectado sem reiniciar o servidor. */
it("Claude ausente, sem login e conectado: o catálogo acompanha cada estado com Conferir login (?fresh=1)", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-claude-estados-"));
  const bin = join(fixture.path, "bin");
  await mkdir(bin);
  const windows = process.platform === "win32";
  const executable = join(bin, windows ? "claude.cmd" : "claude");
  const config = loadConfig(["--data-dir", join(fixture.path, "vault")], {});
  if (!config.ok) throw new Error(config.error.message);
  const server = await startTestServer((port) =>
    createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [
      engineRoutes(createEngineCatalog(config.value.models), { file: join(fixture.path, "engine-preference.json"), vaultDir: join(fixture.path, "vault") }, () => bin),
    ] }),
  );
  const claude = async (fresh = true) => {
    const response = await send(server.port, { path: fresh ? "/api/engines?fresh=1" : "/api/engines" });
    expect(response.status).toBe(200);
    return enginesResponseSchema.parse(response.json).engines.find(({ id }) => id === "claude");
  };
  const script = (exitCode: number, output: string) => {
    const guard = windows
      ? '@echo off\r\nif not "%~1 %~2"=="auth status" exit /b 9\r\n'
      : '#!/bin/sh\n[ "$*" = "auth status" ] || exit 9\n';
    const result = windows ? `echo ${output}\r\nexit /b ${exitCode}\r\n` : `printf '%s\\n' '${output}'\nexit ${exitCode}\n`;
    return writeFile(executable, guard + result, { mode: 0o700 });
  };
  const signedOut = '{"loggedIn":false,"authMethod":"none"}';
  const signedIn = '{"loggedIn":true,"authMethod":"claude.ai","email":"ficticio@example.test"}';
  try {
    // 1. Claude Code ausente: a CLI não está no PATH.
    expect(await claude(false)).toMatchObject({ id: "claude", status: "not_installed", loginStatus: "unknown" });

    // 2. Instalado sem login: a CLI responde auth status dizendo que não entrou.
    await script(1, signedOut);
    expect(await claude()).toMatchObject({ id: "claude", status: "available", loginStatus: "not_logged_in" });

    // 3. Depois do login no terminal, Conferir login vê conectado sem reiniciar o servidor nem o app.
    await script(0, signedIn);
    const connected = await send(server.port, { path: "/api/engines?fresh=1" });
    expect(connected.text).not.toContain("ficticio@example.test");
    expect(enginesResponseSchema.parse(connected.json).engines.find(({ id }) => id === "claude")).toMatchObject({ id: "claude", status: "available", loginStatus: "logged_in" });
    // Sem ?fresh=1 dentro dos 5 s, o cache ainda pode devolver o estado anterior; com ?fresh=1 a leitura é nova.
    expect(await claude(false)).toMatchObject({ loginStatus: "logged_in" });

    // Um login vencido que a CLI ainda reporta conectado não muda o catálogo (quem recusa é a chamada ao Claude,
    // tratada pelo erro de autenticação do chat e da correção); depois de entrar de novo a CLI segue conectada.
    expect(await claude()).toMatchObject({ id: "claude", status: "available", loginStatus: "logged_in" });
  } finally {
    await server.close();
  }
});
