import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { z } from "zod";
import { removeTempDir } from "./temp-dir.ts";

// Card 379: prova no app instalado e já atualizado que, sem language.json, o primeiro idioma segue a regra do
// #274: com estudos existentes fica em português mesmo com o Windows em inglês; sem estudos segue o Windows (inglês).
// Só usa a API local e o language.json gravado pelo próprio app; nada do Tino real é tocado (pastas temporárias).

const [exeArg, studiesSourceArg, workArg] = z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]).parse(process.argv.slice(2));
if (process.platform !== "win32") throw new Error("Este ensaio roda só no Windows.");
if (process.env.TINO_UPDATE_SMOKE === "1") throw new Error("O ensaio de idioma não pode rodar com TINO_UPDATE_SMOKE=1.");

const exe = resolve(exeArg);
const studiesSource = resolve(studiesSourceArg);
const runRoot = join(resolve(workArg), "language-after-update");
const languageFileSchema = z.object({ language: z.enum(["pt", "en"]) });
const healthSchema = z.object({ index: z.object({ state: z.string() }) });
const expectedTitle = { pt: "Hoje", en: "Today" } as const;

function assertOpensIn(label: string, observed: "pt" | "en", expected: "pt" | "en"): void {
  if (observed !== expected) {
    throw new Error(`${label}: esperava que o app abrisse em ${expected}, mas abriu em ${observed}.`);
  }
}

async function freePort(): Promise<number> {
  return await new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolvePort(port)));
    });
  });
}

async function waitReady(port: number, child: ReturnType<typeof spawn>, label: string, output: () => string): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`${label}: o app encerrou antes de ficar pronto (saída ${String(child.exitCode)}).\n${output().slice(-2000)}`);
    const response = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1000) }).catch(() => null);
    if (response?.ok) {
      const parsed = healthSchema.safeParse(await response.json().catch(() => null));
      if (parsed.success && parsed.data.index.state === "ready") return;
    }
    await delay(100);
  }
  throw new Error(`${label}: o servidor local não ficou pronto em 30 s.\n${output().slice(-2000)}`);
}

async function observeLanguage(label: string, vaultDir: string, preferenceDir: string): Promise<{ language: "pt" | "en"; api: string; saved: string }> {
  const languageFile = join(preferenceDir, "language.json");
  if (existsSync(languageFile)) throw new Error(`${label}: ${languageFile} já existia antes de abrir o app.`);
  const caseDir = join(runRoot, label);
  await removeTempDir(caseDir);
  for (const dir of [caseDir, preferenceDir, join(caseDir, "appdata"), join(caseDir, "localappdata"), join(caseDir, "tmp"), join(caseDir, "logs")]) {
    await mkdir(dir, { recursive: true });
  }
  const port = await freePort();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    APPDATA: join(caseDir, "appdata"),
    LOCALAPPDATA: join(caseDir, "localappdata"),
    TEMP: join(caseDir, "tmp"),
    TMP: join(caseDir, "tmp"),
    TINO_LANGUAGE_CHOICE: "1",
  };
  for (const name of ["ELECTRON_RUN_AS_NODE", "TINO_UPDATE_SMOKE", "TINO_OFFLINE_SMOKE", "TINO_WEB_URL", "TINO_DATA_DIR", "TINO_ENGINE_PREFERENCE_DIR", "TINO_INSTALLER_LANG"]) delete env[name];
  const child = spawn(exe, [
    "--hidden", "--port", String(port), "--tutor", "fake",
    "--data-dir", vaultDir, "--engine-preference-dir", preferenceDir,
    "--log-dir", join(caseDir, "logs"), "--index-file", join(caseDir, "index.sqlite"),
    // APPDATA não muda o perfil do Electron no Windows: sem isto o ensaio abriria o perfil de quem o roda.
    `--user-data-dir=${join(caseDir, "electron")}`,
  ], { cwd: caseDir, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let output = "";
  child.stdout?.on("data", (chunk) => { output += String(chunk); });
  child.stderr?.on("data", (chunk) => { output += String(chunk); });
  const exited = new Promise<void>((resolveExit) => child.once("exit", () => resolveExit()));
  try {
    await waitReady(port, child, label, () => output);
    const response = await fetch(`http://127.0.0.1:${port}/api/language`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`${label}: GET /api/language respondeu ${response.status}.\n${output.slice(-2000)}`);
    const api = languageFileSchema.parse(await response.json());
    const saved = languageFileSchema.parse(JSON.parse(await readFile(languageFile, "utf8")));
    if (api.language !== saved.language) throw new Error(`${label}: /api/language disse ${api.language} mas language.json tem ${saved.language}.`);
    return { language: api.language, api: api.language, saved: saved.language };
  } finally {
    if (child.pid !== undefined) await promisify(execFile)("taskkill.exe", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, timeout: 10_000 }).catch(() => {});
    await exited;
    await delay(300);
  }
}

async function studiesCopy(name: string): Promise<string> {
  const target = join(runRoot, name);
  await removeTempDir(target);
  await cp(studiesSource, target, { recursive: true });
  return target;
}

async function emptyVault(name: string): Promise<string> {
  const target = join(runRoot, name);
  await removeTempDir(target);
  await mkdir(target, { recursive: true });
  return target;
}

await removeTempDir(runRoot);
await mkdir(runRoot, { recursive: true });

// Condições do card: Windows em inglês e nenhum language.json nas pastas de preferência usadas.
const systemLocale = Intl.DateTimeFormat().resolvedOptions().locale;
if (/^pt\b/i.test(systemLocale)) throw new Error(`Este ensaio espera Windows em inglês; o locale do sistema é ${systemLocale}.`);
console.log(`Locale do sistema: ${systemLocale}; app instalado: ${exe}`);

// 1) Com estudos e sem language.json: em Windows inglês, abre em português.
const studiesObserved = await observeLanguage("com-estudos", await studiesCopy("vault-com-estudos"), join(runRoot, "prefs-com-estudos"));
console.log(`Observado com estudos: /api/language=${studiesObserved.api}, language.json=${studiesObserved.saved}`);
assertOpensIn("com estudos e Windows em inglês", studiesObserved.language, "pt");
console.log(`PASS: com estudos existentes e sem language.json, o app atualizado abriu em português (${expectedTitle.pt}).`);

// 2) Sem estudos e sem language.json: em Windows inglês, abre em inglês.
const emptyObserved = await observeLanguage("sem-estudos", await emptyVault("vault-sem-estudos"), join(runRoot, "prefs-sem-estudos"));
console.log(`Observado sem estudos: /api/language=${emptyObserved.api}, language.json=${emptyObserved.saved}`);
assertOpensIn("sem estudos e Windows em inglês", emptyObserved.language, "en");
console.log(`PASS: sem estudos e sem language.json, o app atualizado abriu em inglês (${expectedTitle.en}).`);

// 3) Controles negativos: a mesma prova com a regra invertida (expectativa trocada) tem de falhar.
const invertedStudies = await observeLanguage("negativo-com-estudos", await studiesCopy("vault-negativo-com-estudos"), join(runRoot, "prefs-negativo-com-estudos"));
let invertedFailed = false;
try {
  assertOpensIn("regra invertida com estudos", invertedStudies.language, "en");
} catch (error) {
  invertedFailed = true;
  console.log(`PASS: controle negativo com estudos falhou como esperado (${error instanceof Error ? error.message : String(error)}).`);
}
if (!invertedFailed) throw new Error("Controle negativo com estudos passou por engano: a prova não detecta a regra invertida.");

const invertedEmpty = await observeLanguage("negativo-sem-estudos", await emptyVault("vault-negativo-sem-estudos"), join(runRoot, "prefs-negativo-sem-estudos"));
let invertedEmptyFailed = false;
try {
  assertOpensIn("regra invertida sem estudos", invertedEmpty.language, "pt");
} catch (error) {
  invertedEmptyFailed = true;
  console.log(`PASS: controle negativo sem estudos falhou como esperado (${error instanceof Error ? error.message : String(error)}).`);
}
if (!invertedEmptyFailed) throw new Error("Controle negativo sem estudos passou por engano: a prova não detecta a regra invertida.");

console.log("PASS: idioma após atualizar conferido nos dois casos e a prova falha com a regra invertida.");
