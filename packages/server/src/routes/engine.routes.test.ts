import { enginePreferenceResponseSchema, enginesResponseSchema } from "@tino/core";
import { chmod, mkdir, mkdtempDisposable, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { expect, it } from "vitest";
import { loadConfig } from "../config/load-config.ts";
import { createApp } from "../http/create-app.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { engineRoutes } from "./engine.routes.ts";

it("lista os motores e identifica a instalação do Codex só pelo executável no PATH", async () => {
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
    createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [engineRoutes(config.value.models, {
      file: join(fixture.path, "engine-preference.json"),
      vaultDir: join(fixture.path, "vault"),
    }, () => path)] }),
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
      engines: [claude, { ...codex, status: "not_installed" }],
    });

    // Um arquivo vazio basta. A rota consulta metadados, sem invocar a CLI ou precisar de login.
    await writeFile(executable, "", { mode: 0o600 });
    if (!windows) {
      const nonExecutable = await send(server.port, { path: "/api/engines" });
      expect(nonExecutable.json).toEqual(absent.json);
      await chmod(executable, 0o700);
    }
    const present = await send(server.port, { path: "/api/engines" });
    expect(present.status).toBe(200);
    expect(present.headers["cache-control"]).toBe("no-store");
    expect(present.json).toEqual({
      engines: [claude, { ...codex, status: "installed" }],
    });
  } finally {
    await server.close();
  }
});

it("grava a escolha fora do cofre e a recupera depois de reabrir o servidor", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engine-preference-"));
  const vaultDir = join(fixture.path, "vault");
  await mkdir(vaultDir);
  const config = loadConfig(["--data-dir", vaultDir], {
    LOCALAPPDATA: join(fixture.path, "local"),
  });
  if (!config.ok) throw new Error(config.error.message);
  const file = config.value.enginePreferenceFile;
  const path = "/api/engines/preference";
  const openServer = () => startTestServer((port) =>
    createApp({
      port, devOrigins: false, webDist: null, log: () => {},
      routers: [engineRoutes(config.value.models, { file, vaultDir }, () => undefined)],
    }),
  );
  const preference = { engineId: "codex", modelId: "gpt-6.2-astra", effort: "high" };
  const server = await openServer();
  try {
    expect((await send(server.port, { path })).json).toEqual({ preference: null });
    async function save(body: unknown) {
      return send(server.port, {
        path, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
    }
    const initial = { engineId: "claude", modelId: config.value.models.chat, effort: "default" };
    expect((await save(initial)).json).toEqual({ preference: initial });
    const saved = await save(preference);
    expect(saved.status).toBe(200);
    expect(enginePreferenceResponseSchema.parse(saved.json)).toEqual({ preference });
    expect(saved.headers["cache-control"]).toBe("no-store");

    for (const invalid of [
      { ...preference, engineId: "unknown" },
      { ...preference, engineId: "claude" },
      { ...preference, modelId: "missing" },
      { ...preference, effort: "max" },
      { engineId: "claude", modelId: "haiku", effort: "high" },
      { ...preference, path: vaultDir },
    ]) {
      expect((await save(invalid)).status).toBe(400);
    }
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual(preference);
    expect(await readdir(vaultDir)).toEqual([]);
  } finally {
    await server.close();
  }

  const restarted = await openServer();
  try {
    const loaded = await send(restarted.port, { path });
    expect(loaded.status).toBe(200);
    expect(loaded.json).toEqual({ preference });

    await writeFile(file, JSON.stringify({ ...preference, modelId: "removed" }));
    expect((await send(restarted.port, { path })).json).toEqual({ preference: null });
    await writeFile(file, "{");
    expect((await send(restarted.port, { path })).json).toEqual({ preference: null });
  } finally {
    await restarted.close();
  }
});

it.each(["direta", "link"])("recusa gravar dentro do cofre com pasta local %s", async (location) => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engine-overlap-"));
  const vaultDir = join(fixture.path, "vault");
  await mkdir(vaultDir);
  const alias = join(fixture.path, "alias");
  if (location === "link") await symlink(vaultDir, alias, "junction");
  const local = location === "link" ? alias : join(vaultDir, "local");
  const config = loadConfig(["--data-dir", vaultDir], { LOCALAPPDATA: local });
  if (!config.ok) throw new Error(config.error.message);
  const server = await startTestServer((port) =>
    createApp({
      port, devOrigins: false, webDist: null, log: () => {},
      routers: [engineRoutes(config.value.models, { file: config.value.enginePreferenceFile, vaultDir })],
    }),
  );
  try {
    const result = await send(server.port, {
      path: "/api/engines/preference",
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ engineId: "claude", modelId: config.value.models.chat, effort: "default" }),
    });
    expect(result.status).toBe(500);
    expect(await readdir(vaultDir)).toEqual([]);
  } finally {
    await server.close();
  }
});
