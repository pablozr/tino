import { enginePreferenceResponseSchema, enginesResponseSchema } from "@tino/core";
import { execFile } from "node:child_process";
import * as fs from "node:fs/promises";
import { chmod, mkdir, mkdtempDisposable, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";
import { expect, it, vi } from "vitest";
import { codexPilotLoginCommand, codexPilotProfile, ensureCodexPilotHome } from "../config/codex-pilot.ts";
import { createEngineCatalog } from "../config/engine-catalog.ts";
import { readClaudeLoginStatus, readCodexLoginStatus } from "../config/provider-login-status.ts";
import { loadConfig } from "../config/load-config.ts";
import { createApp } from "../http/create-app.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { engineRoutes } from "./engine.routes.ts";

const exec = promisify(execFile);

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof fs>();
  return { ...actual, readFile: vi.fn(actual.readFile), open: vi.fn(actual.open) };
});

// Um perfil e um servidor para cada cenário: sob carga, cada CLI falsa custa uma criação de processo
// no Windows, então os status ficam em testes curtos em vez de uma fila longa no mesmo timeout.
async function openCodexRoutes(fixturePath: string) {
  const windows = process.platform === "win32";
  const name = windows ? "codex.cmd" : "codex";
  const directory = join(fixturePath, "cli bin");
  const installOnPath = windows ? `"${directory}"` : directory;
  const path = [join(fixturePath, "missing"), "", fixturePath, installOnPath].join(delimiter);
  await mkdir(join(fixturePath, name)); // Um diretório com o mesmo nome não é executável.
  await mkdir(directory);
  const executable = join(directory, name);
  const callsFile = join(fixturePath, "calls.txt");
  const config = loadConfig(["--model-chat", "claude-sonnet-5-5"], {
    TINO_MODEL_RESEARCH: "default",
    TINO_MODEL_GRADER: "sonnet",
    TINO_MODEL_JUDGE: "claude-ficticio",
  });
  if (!config.ok) throw new Error(config.error.message);
  const storage = { file: join(fixturePath, "engine-preference.json"), vaultDir: join(fixturePath, "vault") };
  // O resolvedor permite alternar entre "perfil sem login" (null, sem abrir processo) e a CLI falsa.
  let pilotHome: string | null = fixturePath;
  const setPilotHome = (next: string | null) => { pilotHome = next; };
  const server = await startTestServer((port) =>
    createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [
      engineRoutes(createEngineCatalog(config.value.models), storage, () => path, () => Promise.resolve(pilotHome)),
    ] }),
  );
  const efforts = ["default", "low", "medium", "high"];
  const claude = {
    id: "claude", name: "Claude", status: "not_installed", loginStatus: "unknown",
    models: [
      { id: "claude-sonnet-5-5", efforts },
      { id: "claude-haiku-5-5", efforts: ["default"] },
      { id: "default", efforts: ["default"] },
      { id: "claude-opus-5-5", efforts: ["default"] },
      { id: "claude-ficticio", efforts: ["default"] },
    ],
  };
  const codex = {
    id: "codex", name: "Codex",
    // Card 250: sem o piloto na main, o Codex vem sempre com pilot false.
    pilot: false,
    loginCommand: codexPilotLoginCommand(codexPilotProfile(storage.file)),
    models: [{ id: "gpt-6.2-sol", efforts }, { id: "gpt-6.2-astra", efforts }],
  };
  let now = Date.now();
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  const advanceCache = () => { now += 5_001; };
  async function writeCli(exitCode: number, output: string, options: { track?: boolean; mode?: number } = {}) {
    const correctArgs = windows
      ? '@echo off\r\nif not "%~1 %~2"=="login status" exit /b 9\r\n'
      : '#!/bin/sh\n[ "$*" = "login status" ] || exit 9\n';
    const exit = windows ? "exit /b" : "exit";
    const trackCall = options.track ? `echo call >> "${callsFile}"\n` : "";
    await writeFile(executable, correctArgs + trackCall + `echo ${output} >&2\n${exit} ${exitCode}\n`, { mode: options.mode ?? 0o700 });
  }
  async function fetchEngines(pathname = "/api/engines") {
    const response = await send(server.port, { path: pathname });
    expect(response.status).toBe(200);
    return { response, json: response.json, engines: enginesResponseSchema.parse(response.json).engines };
  }
  return { windows, executable, callsFile, server, claude, codex, clock, advanceCache, setPilotHome, writeCli, fetchEngines };
}

it("lista os motores, identifica a instalação e reutiliza o status de login do Codex", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const routes = await openCodexRoutes(fixture.path);
  const { windows, executable, callsFile, server, claude, codex, clock, advanceCache, setPilotHome, writeCli, fetchEngines } = routes;
  try {
    const absent = await fetchEngines();
    expect(absent.json).toEqual({
      engines: [claude, { ...codex, status: "not_installed", loginStatus: "unknown" }],
    });

    await writeCli(0, "Logged in using ChatGPT", { track: true, mode: windows ? 0o700 : 0o600 });
    if (!windows) {
      advanceCache();
      const nonExecutable = await fetchEngines();
      expect(nonExecutable.json).toEqual(absent.json);
      await chmod(executable, 0o700);
    }
    advanceCache();
    const [present, concurrent] = await Promise.all([fetchEngines(), fetchEngines()]);
    expect(present.response.headers["cache-control"]).toBe("no-store");
    expect(present.json).toEqual({
      engines: [claude, { ...codex, status: "installed", loginStatus: "logged_in" }],
    });
    expect(concurrent.json).toEqual(present.json);
    expect((await readFile(callsFile, "utf8")).trim()).toBe("call");

    // Sem o perfil do piloto o estado seria "unknown"; dentro dos 5 s o cache mantém "logged_in" sem abrir a CLI.
    setPilotHome(null);
    const cached = await fetchEngines();
    expect(cached.json).toEqual(present.json);
    expect((await readFile(callsFile, "utf8")).trim()).toBe("call");
  } finally {
    clock.mockRestore();
    await server.close();
  }
});

it("busca o status novo do Codex com ?fresh=1 antes de o cache vencer", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const routes = await openCodexRoutes(fixture.path);
  const { server, claude, codex, clock, advanceCache, setPilotHome, writeCli, fetchEngines } = routes;
  try {
    await writeCli(0, "Logged in using ChatGPT");
    setPilotHome(null);
    advanceCache();
    expect((await fetchEngines()).json).toEqual({
      engines: [claude, { ...codex, status: "installed", loginStatus: "unknown" }],
    });
    setPilotHome(fixture.path);
    // Card 249: "Conferir login" pede ?fresh=1 e vê o estado novo antes de o cache vencer.
    const fresh = await fetchEngines("/api/engines?fresh=1");
    expect(fresh.json).toEqual({
      engines: [claude, { ...codex, status: "installed", loginStatus: "logged_in" }],
    });
    setPilotHome(null);
    expect((await fetchEngines()).json).toEqual(fresh.json);
    expect((await send(server.port, { path: "/api/engines?fresh=sim" })).status).toBe(400);
  } finally {
    clock.mockRestore();
    await server.close();
  }
});

it("relê o status do Codex quando o cache de 5 s vence", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const routes = await openCodexRoutes(fixture.path);
  const { server, claude, codex, clock, advanceCache, setPilotHome, writeCli, fetchEngines } = routes;
  try {
    await writeCli(1, "Not logged in");
    setPilotHome(null);
    advanceCache();
    expect((await fetchEngines()).json).toEqual({
      engines: [claude, { ...codex, status: "installed", loginStatus: "unknown" }],
    });
    setPilotHome(fixture.path);
    advanceCache();
    expect((await fetchEngines()).json).toEqual({
      engines: [claude, { ...codex, status: "installed", loginStatus: "not_logged_in" }],
    });
  } finally {
    clock.mockRestore();
    await server.close();
  }
});

it.each([
  { label: "outro tipo de autenticação", exitCode: 0, output: "API key configured" },
  { label: "um erro interno", exitCode: 1, output: "fake-internal-error" },
])("devolve estado desconhecido quando o Codex retorna $label", async ({ exitCode, output }) => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const windows = process.platform === "win32";
  const executable = join(fixture.path, windows ? "codex.cmd" : "codex");
  const script = windows
    ? `@echo off\r\nif not "%~1 %~2"=="login status" exit /b 9\r\necho ${output} >&2\r\nexit /b ${exitCode}\r\n`
    : `#!/bin/sh\n[ "$*" = "login status" ] || exit 9\necho "${output}" >&2\nexit ${exitCode}\n`;
  await writeFile(executable, script, { mode: 0o700 });
  await expect(readCodexLoginStatus(executable)).resolves.toBe("unknown");
});

it("consulta o perfil do piloto quando o piloto está ativo, mesmo antes de salvar a preferência", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const file = join(fixture.path, "engine-preference.json");
  const vaultDir = join(fixture.path, "vault");
  const profile = join(fixture.path, "codex-pilot");
  await Promise.all([mkdir(vaultDir), mkdir(profile)]);
  const home = await realpath(profile);
  const defaultHome = join(fixture.path, "codex-default");
  const windows = process.platform === "win32";
  const executable = join(fixture.path, windows ? "codex.cmd" : "codex");
  const script = windows
    ? '@echo off\r\nif not "%~1 %~2"=="login status" exit /b 9\r\n'
      + 'if "%CODEX_HOME%"=="' + home + '" (echo Not logged in & exit /b 1)\r\n'
      + 'if "%CODEX_HOME%"=="' + defaultHome + '" (echo Logged in using ChatGPT & exit /b 0)\r\nexit /b 9\r\n'
    : '#!/bin/sh\n[ "$*" = "login status" ] || exit 9\n'
      + 'if [ "$CODEX_HOME" = "' + home + '" ]; then echo Not logged in; exit 1; fi\n'
      + 'if [ "$CODEX_HOME" = "' + defaultHome + '" ]; then echo Logged in using ChatGPT; exit 0; fi\nexit 9\n';
  await writeFile(executable, script, { mode: 0o700 });
  const config = loadConfig(["--data-dir", vaultDir], {});
  if (!config.ok) throw new Error(config.error.message);
  let pilotAvailable = true;
  const server = await startTestServer((port) => createApp({
    port, devOrigins: false, webDist: null, log: () => {},
    routers: [engineRoutes(createEngineCatalog(config.value.models), { file, vaultDir }, () => fixture.path, () => pilotAvailable ? ensureCodexPilotHome(profile, vaultDir) : Promise.resolve(null))],
  }));
  async function loginStatus(path = "/api/engines") {
    const response = await send(server.port, { path });
    expect(response.status).toBe(200);
    return enginesResponseSchema.parse(response.json).engines.find(({ id }) => id === "codex")?.loginStatus;
  }
  vi.stubEnv("CODEX_HOME", defaultHome);
  try {
    // Perfil padrão logado não conta: quem manda é o perfil isolado do piloto.
    expect(await loginStatus()).toBe("not_logged_in");
    const saved = await send(server.port, {
      path: "/api/engines/preference", method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ engineId: "codex", modelId: "gpt-6.2-sol", effort: "default" }),
    });
    expect(saved.status).toBe(200);
    expect(await loginStatus()).toBe("not_logged_in");
    pilotAvailable = false;
    expect(await loginStatus()).toBe("not_logged_in");
    expect(await loginStatus("/api/engines?fresh=1")).toBe("unknown");
    expect(process.env.CODEX_HOME).toBe(defaultHome);
  } finally {
    vi.unstubAllEnvs();
    await server.close();
  }
});

it.runIf(process.platform === "win32")("cria a pasta ausente e o comando informado loga no perfil do piloto com espaço e acento", { timeout: 20_000 }, async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const preferenceDir = join(fixture.path, "Preferências do João");
  const vaultDir = join(fixture.path, "vault");
  await mkdir(vaultDir);
  const config = loadConfig(["--data-dir", vaultDir, "--engine-preference-dir", preferenceDir], {});
  if (!config.ok) throw new Error(config.error.message);
  const profile = codexPilotProfile(config.value.enginePreferenceFile);
  expect(profile).toContain("Preferências do João");
  await expect(fs.stat(profile)).rejects.toMatchObject({ code: "ENOENT" });

  const binDir = join(fixture.path, "bin");
  const defaultHome = join(fixture.path, "codex-default");
  await Promise.all([mkdir(binDir), mkdir(defaultHome)]);
  await writeFile(join(defaultHome, "fake-session.txt"), "default-ficticio");
  // CLI falsa em lote: sem um segundo Node por consulta, o status cabe no limite real de 2 s mesmo sob carga.
  const executable = join(binDir, "codex.cmd");
  await writeFile(executable, [
    "@echo off",
    'if "%~1"=="login" if "%~2"=="status" goto status',
    'if "%~1"=="login" if "%~2"=="" goto login',
    "exit /b 9",
    ":status",
    'if not "%CODEX_HOME%"=="" if exist "%CODEX_HOME%\\fake-session.txt" goto logged_in',
    "1>&2 echo Not logged in",
    "exit /b 1",
    ":logged_in",
    "1>&2 echo Logged in using ChatGPT",
    "exit /b 0",
    ":login",
    'if "%CODEX_HOME%"=="" exit /b 9',
    'if not exist "%CODEX_HOME%\\" exit /b 9',
    '> "%CODEX_HOME%\\fake-session.txt" echo ficticio',
    "exit /b 0",
    "",
  ].join("\r\n"));

  const server = await startTestServer((port) => createApp({
    port, devOrigins: false, webDist: null, log: () => {},
    routers: [engineRoutes(createEngineCatalog(config.value.models), { file: config.value.enginePreferenceFile, vaultDir }, () => binDir, () => ensureCodexPilotHome(profile, vaultDir))],
  }));
  vi.stubEnv("CODEX_HOME", defaultHome);
  async function readEngines(path = "/api/engines") {
    const response = await send(server.port, { path });
    expect(response.status).toBe(200);
    return enginesResponseSchema.parse(response.json);
  }
  try {
    const before = await readEngines();
    const codex = before.engines.find(({ id }) => id === "codex");
    if (!codex || codex.id !== "codex") throw new Error("Codex ausente no catálogo.");
    expect(codex.loginStatus).toBe("not_logged_in");
    const loginCommand = codex.loginCommand;
    if (!loginCommand) throw new Error("Comando de login ausente no Codex.");
    expect(loginCommand).toBe(codexPilotLoginCommand(profile));
    expect(loginCommand).toContain("'");
    expect((await fs.stat(profile)).isDirectory()).toBe(true);
    expect(await readdir(vaultDir)).toEqual([]);

    const powershell = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    await exec(powershell, ["-NoProfile", "-NonInteractive", "-Command", loginCommand], {
      env: { ...process.env, PATH: binDir + delimiter + (process.env.PATH ?? ""), CODEX_HOME: defaultHome },
      timeout: 15_000,
      windowsHide: true,
    });

    expect((await readFile(join(profile, "fake-session.txt"), "utf8")).trim()).toBe("ficticio");
    expect((await readEngines("/api/engines?fresh=1")).engines.find(({ id }) => id === "codex")?.loginStatus).toBe("logged_in");
    expect(await readdir(defaultHome)).toEqual(["fake-session.txt"]);
    expect(await readFile(join(defaultHome, "fake-session.txt"), "utf8")).toBe("default-ficticio");
    expect(process.env.CODEX_HOME).toBe(defaultHome);
    expect(await readdir(vaultDir)).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
    await server.close();
  }
});

it.runIf(process.platform === "win32")("encerra também o processo filho do shim do Codex", { timeout: 7_000 }, async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const executable = join(fixture.path, "codex.cmd");
  const script = join(fixture.path, "child.cjs");
  const pidFile = join(fixture.path, "child.pid");
  await writeFile(script, 'require("node:fs").writeFileSync(process.argv[2], String(process.pid)); setInterval(() => {}, 1000);');
  await writeFile(executable, `@echo off\r\n"${process.execPath}" "${script}" "${pidFile}"\r\n`);
  const status = await readCodexLoginStatus(executable);
  const pid = Number(await readFile(pidFile, "utf8"));
  expect(pid).toBeGreaterThan(0);
  try {
    expect(status).toBe("unknown");
    await expect.poll(() => {
      try {
        process.kill(pid, 0);
        return false;
      } catch (error) {
        return (error as NodeJS.ErrnoException).code === "ESRCH";
      }
    }).toBe(true);
  } finally {
    // Limpa só o filho fictício se o teste detectar uma regressão.
    try { process.kill(pid); } catch { /* já encerrado */ }
  }
});

it("devolve estado desconhecido quando a CLI excede o tempo limite", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const windows = process.platform === "win32";
  const executable = join(fixture.path, windows ? "codex.cmd" : "codex");
  // O loop fica no próprio processo da CLI falsa, sem deixar um filho ativo após o timeout.
  const script = windows ? "@echo off\r\n:wait\r\ngoto wait\r\n" : "#!/bin/sh\nwhile :; do :; done\n";
  await writeFile(executable, script, { mode: 0o700 });
  await expect(readCodexLoginStatus(executable, 100)).resolves.toBe("unknown");
});

const claudeStatusCases = [
  { label: "conta claude.ai logada", exitCode: 0, output: '{"loggedIn":true,"authMethod":"claude.ai","email":"ficticio@example.test"}', loginStatus: "logged_in" },
  { label: "deslogada", exitCode: 1, output: '{"loggedIn":false,"authMethod":"none"}', loginStatus: "not_logged_in" },
  { label: "chave de API", exitCode: 0, output: '{"loggedIn":true,"authMethod":"api_key"}', loginStatus: "unknown" },
  { label: "saída inconsistente", exitCode: 1, output: '{"loggedIn":true,"authMethod":"claude.ai"}', loginStatus: "unknown" },
  { label: "erro sem JSON", exitCode: 1, output: "erro ficticio", loginStatus: "unknown" },
] as const;

// Um estado por teste para cada CLI falsa caber no timeout padrão mesmo com a máquina carregada.
it.each(claudeStatusCases)("informa a conta Claude pelo comando de status sem abrir a credencial: $label", async ({ exitCode, output, loginStatus }) => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const windows = process.platform === "win32";
  const executable = join(fixture.path, windows ? "claude.cmd" : "claude");
  const credential = join(fixture.path, ".credentials.json");
  await writeFile(credential, "credencial ficticia, sem dados de login");
  const read = vi.mocked(fs.readFile).mockClear();
  const open = vi.mocked(fs.open).mockClear();
  const config = loadConfig(["--data-dir", join(fixture.path, "vault")], {});
  if (!config.ok) throw new Error(config.error.message);
  const server = await startTestServer((port) =>
    createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [
      engineRoutes(createEngineCatalog(config.value.models), { file: config.value.enginePreferenceFile, vaultDir: config.value.dataDir }, () => fixture.path),
    ] }),
  );
  const correctArgs = windows
    ? '@echo off\r\nif not "%~1 %~2"=="auth status" exit /b 9\r\nif defined ANTHROPIC_API_KEY exit /b 9\r\n'
    : '#!/bin/sh\n[ "$*" = "auth status" ] && [ -z "$ANTHROPIC_API_KEY" ] || exit 9\n';
  let now = Date.now();
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  vi.stubEnv("ANTHROPIC_API_KEY", "chave-ficticia");
  vi.stubEnv("CLAUDE_CONFIG_DIR", fixture.path);
  try {
    const absent = await send(server.port, { path: "/api/engines" });
    // Sem a CLI no PATH, o Claude aparece como não instalado (card 248).
    expect(enginesResponseSchema.parse(absent.json).engines[0]).toMatchObject({
      id: "claude", status: "not_installed", loginStatus: "unknown",
    });
    const result = windows ? `echo ${output}\r\nexit /b ${exitCode}\r\n` : `printf '%s\\n' '${output}'\nexit ${exitCode}\n`;
    await writeFile(executable, correctArgs + result, { mode: 0o700 });
    now += 5_001;
    const response = await send(server.port, { path: "/api/engines" });
    expect(response.status).toBe(200);
    expect(enginesResponseSchema.parse(response.json).engines[0]).toMatchObject({
      id: "claude", status: "available", loginStatus,
    });
    expect(response.text).not.toContain("ficticio@example.test");
    expect([...read.mock.calls, ...open.mock.calls].map(([file]) => String(file))).not.toContain(credential);
  } finally {
    vi.unstubAllEnvs();
    clock.mockRestore();
    await server.close();
  }
});

it("devolve estado desconhecido quando o status do Claude não responde", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const windows = process.platform === "win32";
  const executable = join(fixture.path, windows ? "claude.cmd" : "claude");
  const script = windows ? "@echo off\r\n:wait\r\ngoto wait\r\n" : "#!/bin/sh\nwhile :; do :; done\n";
  await writeFile(executable, script, { mode: 0o700 });
  await expect(readClaudeLoginStatus(executable, 100)).resolves.toBe("unknown");
});

it.each([false, true])("persiste a escolha fora do cofre após reinício (pasta explícita: %s)", async (isolated) => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engine-preference-"));
  const vaultDir = join(fixture.path, "vault");
  await mkdir(vaultDir);
  const local = join(fixture.path, "local");
  const preferenceDir = isolated ? join(fixture.path, "preference") : join(local, "Tino");
  const args = ["--data-dir", vaultDir];
  if (isolated) args.push("--engine-preference-dir", preferenceDir);
  const config = loadConfig(args, { LOCALAPPDATA: local });
  if (!config.ok) throw new Error(config.error.message);
  const file = config.value.enginePreferenceFile;
  const path = "/api/engines/preference";
  const openServer = () => startTestServer((port) =>
    createApp({
      port, devOrigins: false, webDist: null, log: () => {},
      routers: [engineRoutes(createEngineCatalog(config.value.models), { file, vaultDir }, () => undefined)],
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

    const legacy = { engineId: "claude", modelId: "opus", effort: "default" };
    const normalized = { ...legacy, modelId: "claude-opus-5-5" };
    await writeFile(file, JSON.stringify(legacy));
    expect((await send(server.port, { path })).json).toEqual({ preference: normalized });
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual(legacy);
    expect((await save(legacy)).json).toEqual({ preference: normalized });
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual(normalized);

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
    expect(JSON.parse(await readFile(join(preferenceDir, "engine-preference.json"), "utf8"))).toEqual(preference);
    if (isolated) await expect(readdir(local)).rejects.toMatchObject({ code: "ENOENT" });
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
  const config = loadConfig(["--data-dir", vaultDir], { TINO_ENGINE_PREFERENCE_DIR: local });
  if (!config.ok) throw new Error(config.error.message);
  const server = await startTestServer((port) =>
    createApp({
      port, devOrigins: false, webDist: null, log: () => {},
      routers: [engineRoutes(createEngineCatalog(config.value.models), { file: config.value.enginePreferenceFile, vaultDir })],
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
