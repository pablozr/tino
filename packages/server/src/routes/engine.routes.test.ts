import { enginesResponseSchema } from "@tino/core";
import { chmod, mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { expect, it } from "vitest";
import { readCodexLoginStatus } from "../config/codex-login-status.ts";
import { loadConfig } from "../config/load-config.ts";
import { createApp } from "../http/create-app.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { engineRoutes } from "./engine.routes.ts";

it("lista os motores, identifica a instalação e consulta apenas o status de login do Codex", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const windows = process.platform === "win32";
  const name = windows ? "codex.cmd" : "codex";
  const directory = join(fixture.path, "cli bin");
  const installOnPath = windows ? `"${directory}"` : directory;
  const path = [join(fixture.path, "missing"), "", fixture.path, installOnPath].join(delimiter);
  await mkdir(join(fixture.path, name)); // Um diretório com o mesmo nome não é executável.
  await mkdir(directory);
  const executable = join(directory, name);
  const config = loadConfig(["--model-chat", "claude-sonnet-5-5"], {
    TINO_MODEL_RESEARCH: "default",
    TINO_MODEL_GRADER: "opus",
    TINO_MODEL_JUDGE: "claude-ficticio",
  });
  if (!config.ok) throw new Error(config.error.message);
  const server = await startTestServer((port) =>
    createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [engineRoutes(config.value.models, () => path)] }),
  );
  const efforts = ["default", "low", "medium", "high"];
  const claude = {
    id: "claude", name: "Claude", status: "available",
    models: [
      { id: "claude-sonnet-5-5", efforts },
      { id: "haiku", efforts: ["default"] },
      { id: "default", efforts: ["default"] },
      { id: "opus", efforts: ["default"] },
      { id: "claude-ficticio", efforts: ["default"] },
    ],
  };
  const codex = {
    id: "codex", name: "Codex",
    models: [{ id: "gpt-6.2-sol", efforts }, { id: "gpt-6.2-astra", efforts }],
  };
  try {
    const absent = await send(server.port, { path: "/api/engines" });
    expect(absent.status).toBe(200);
    expect(enginesResponseSchema.parse(absent.json)).toEqual({
      engines: [claude, { ...codex, status: "not_installed", loginStatus: "unknown" }],
    });

    const correctArgs = windows
      ? '@echo off\r\nif not "%~1 %~2"=="login status" exit /b 9\r\n'
      : '#!/bin/sh\n[ "$*" = "login status" ] || exit 9\n';
    const exit = windows ? "exit /b" : "exit";
    await writeFile(executable, correctArgs + `echo Logged in using ChatGPT >&2\n${exit} 0\n`, { mode: 0o600 });
    if (!windows) {
      const nonExecutable = await send(server.port, { path: "/api/engines" });
      expect(nonExecutable.json).toEqual(absent.json);
      await chmod(executable, 0o700);
    }
    const present = await send(server.port, { path: "/api/engines" });
    expect(present.status).toBe(200);
    expect(present.headers["cache-control"]).toBe("no-store");
    expect(present.json).toEqual({
      engines: [claude, { ...codex, status: "installed", loginStatus: "logged_in" }],
    });

    await writeFile(executable, correctArgs + `echo Not logged in >&2\n${exit} 1\n`);
    const signedOut = await send(server.port, { path: "/api/engines" });
    expect(signedOut.json).toEqual({
      engines: [claude, { ...codex, status: "installed", loginStatus: "not_logged_in" }],
    });

    await writeFile(executable, correctArgs + `echo fake-internal-error >&2\n${exit} 1\n`);
    const failed = await send(server.port, { path: "/api/engines" });
    expect(failed.json).toEqual({
      engines: [claude, { ...codex, status: "installed", loginStatus: "unknown" }],
    });

    await writeFile(executable, correctArgs + `echo API key configured >&2\n${exit} 0\n`);
    const otherAuth = await send(server.port, { path: "/api/engines" });
    expect(otherAuth.json).toEqual({
      engines: [claude, { ...codex, status: "installed", loginStatus: "unknown" }],
    });
  } finally {
    await server.close();
  }
});

it("devolve estado desconhecido quando a CLI excede o tempo limite", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const windows = process.platform === "win32";
  const executable = join(fixture.path, windows ? "codex.cmd" : "codex");
  // O loop fica no próprio processo da CLI falsa, sem deixar um filho ativo após o timeout.
  const script = windows ? "@echo off\r\n:wait\r\ngoto wait\r\n" : "#!/bin/sh\nwhile :; do :; done\n";
  await writeFile(executable, script, { mode: 0o700 });
  await expect(readCodexLoginStatus(executable, 250)).resolves.toBe("unknown");
});
