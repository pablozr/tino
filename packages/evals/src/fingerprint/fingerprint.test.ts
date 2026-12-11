import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "@tino/agent";
import { AUTHOR_INPUTS, BEHAVIOR_INPUTS, RESEARCH_INPUTS, listInputFiles } from "./behavior-inputs.ts";
import { main } from "./check-fingerprint.ts";
import { computeCaseHashes, computeFingerprint } from "./compute.ts";

const evalsDir = join(import.meta.dirname, "..", "..");
const repoRoot = join(evalsDir, "..", "..");

let tmp: string;
beforeEach(async () => void (tmp = await mkdtemp(join(tmpdir(), "tino-fingerprint-"))));
afterEach(() => rm(tmp, { recursive: true, force: true }));

/** Cópia mínima do repositório: só os arquivos que entram na impressão digital e o package.json do agente. */
async function copyInputs() {
  const files = [(await Promise.all(BEHAVIOR_INPUTS.map((entry) => listInputFiles(repoRoot, entry)))).flat(), ["packages/agent/package.json"]].flat();
  for (const file of files) {
    await mkdir(dirname(join(tmp, file)), { recursive: true });
    await cp(join(repoRoot, file), join(tmp, file));
  }
  return files;
}

async function runCheck(args: string[], env: Record<string, string | undefined> = {}) {
  const lines: string[] = [];
  const code = await main(args, { out: (line) => lines.push(line), env });
  return { code, text: lines.join("\n") };
}

async function writeBaseline(dir: string, overrides: { combined?: string; caseHash?: string } = {}) {
  const fingerprint = await computeFingerprint(repoRoot);
  const hashes = await computeCaseHashes(evalsDir);
  const baseline = {
    schemaVersion: 1,
    suite: "smoke",
    createdAt: "2026-12-10T09:00:00.000Z",
    commit: "abc1234",
    trials: 1,
    promptVersions: {},
    models: DEFAULT_MODELS,
    fingerprint: { combined: overrides.combined ?? fingerprint.combined, files: fingerprint.files },
    cases: { "session-basic": { passRate: 1, trials: 1, caseHash: overrides.caseHash ?? hashes["session-basic"] } },
    totals: { passRate: 1, costUsdEstimate: null },
  };
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "smoke.json"), JSON.stringify(baseline));
  return join(dir, "smoke.json");
}

describe("entradas de comportamento", () => {
  it("todo padrão casa pelo menos um arquivo e nenhuma entrada fica fora do agente, do core e dos evals", async () => {
    for (const entry of BEHAVIOR_INPUTS) {
      expect(await listInputFiles(repoRoot, entry), `${entry.dir} ${entry.pattern}`).not.toHaveLength(0);
      expect(entry.dir).toMatch(/^packages\/(agent|core|evals)\//);
    }
  });

  it("não inclui testes", async () => {
    const files = (await Promise.all(BEHAVIOR_INPUTS.map((entry) => listInputFiles(repoRoot, entry)))).flat();
    expect(files.filter((file) => /\.test(?:-data)?\./.test(file))).toEqual([]);
  });
});

describe("entradas por papel", () => {
  it("cada entrada casa um arquivo e tudo que casam já está em BEHAVIOR_INPUTS", async () => {
    const all = new Set((await Promise.all(BEHAVIOR_INPUTS.map((entry) => listInputFiles(repoRoot, entry)))).flat());
    for (const entry of [...AUTHOR_INPUTS, ...RESEARCH_INPUTS]) {
      const files = await listInputFiles(repoRoot, entry);
      expect(files, `${entry.dir} ${entry.pattern}`).not.toHaveLength(0);
      for (const file of files) expect(all.has(file), file).toBe(true);
    }
  });

  it("mudar o guia de aulas muda o fingerprint geral e o do autor, sem mudar o da pesquisa", async () => {
    const files = await copyInputs();
    const guide = "packages/agent/src/prompts/author-lesson.guide.md";
    expect(files).toContain(guide);
    const before = { overall: await computeFingerprint(tmp), author: await computeFingerprint(tmp, AUTHOR_INPUTS), research: await computeFingerprint(tmp, RESEARCH_INPUTS) };
    await writeFile(join(tmp, guide), "outro guia\n");
    expect((await computeFingerprint(tmp)).combined).not.toBe(before.overall.combined);
    expect((await computeFingerprint(tmp, AUTHOR_INPUTS)).combined).not.toBe(before.author.combined);
    expect((await computeFingerprint(tmp, RESEARCH_INPUTS)).combined).toBe(before.research.combined);
  });
});

describe("computeFingerprint", () => {
  it("dá o mesmo hash com CRLF e LF e ignora arquivos fora da lista", async () => {
    const files = await copyInputs();
    const before = await computeFingerprint(tmp);
    const md = files.find((file) => file.endsWith(".md")) ?? "";
    await writeFile(join(tmp, md), (await readFile(join(tmp, md), "utf8")).replaceAll("\n", "\r\n"));
    await writeFile(join(tmp, "packages/agent/src/prompts/estilo.css"), "body { color: red; }");
    expect(await computeFingerprint(tmp)).toEqual(before);
  });

  it("muda quando um prompt muda e inclui a versão do SDK", async () => {
    await copyInputs();
    const before = await computeFingerprint(tmp);
    await writeFile(join(tmp, "packages/agent/src/prompts/tutor.system.md"), "outro prompt\n");
    const after = await computeFingerprint(tmp);
    expect(after.combined).not.toBe(before.combined);
    expect(Object.keys(after.files).some((key) => key.startsWith("sdk:"))).toBe(true);
  });
});

describe("check-fingerprint", () => {
  it("sem baseline avisa e sai com 0", async () => {
    const result = await runCheck(["--baselines", join(tmp, "vazia")]);
    expect(result).toEqual({ code: 0, text: "eval-fingerprint: no live baseline yet (EV13 pending); skipping" });
  });

  it("baseline igual ao comportamento atual sai com 0", async () => {
    await writeBaseline(tmp);
    expect((await runCheck(["--baselines", tmp])).code).toBe(0);
  });

  it("comportamento diferente sai com 1 e mostra o comando exato", async () => {
    await writeBaseline(tmp, { combined: "0000000000000000" });
    const result = await runCheck(["--baselines", tmp, "--strict"]);
    expect(result.code).toBe(1);
    expect(result.text).toContain("npm run eval -- --suite smoke --trials 1 --update-baseline --yes");
    expect(result.text).toContain("eval:fingerprint -- --accept");
  });

  it("comportamento diferente sem strict só avisa e sai com 0", async () => {
    await writeBaseline(tmp, { combined: "0000000000000000" });
    const result = await runCheck(["--baselines", tmp]);
    expect(result.code).toBe(0);
    expect(result.text).toContain("warning only");
    expect(result.text).toContain("--update-baseline");
  });

  it("comportamento diferente com CI definido sai com 1", async () => {
    await writeBaseline(tmp, { combined: "0000000000000000" });
    expect((await runCheck(["--baselines", tmp], { CI: "true" })).code).toBe(1);
  });

  it("caso alterado sem strict sai com 0", async () => {
    await writeBaseline(tmp, { caseHash: "0000000000000000" });
    expect((await runCheck(["--baselines", tmp])).code).toBe(0);
  });

  it("caso alterado sai com 1 e aponta o caso", async () => {
    await writeBaseline(tmp, { caseHash: "0000000000000000" });
    const result = await runCheck(["--baselines", tmp, "--strict"]);
    expect(result.code).toBe(1);
    expect(result.text).toContain("npm run eval -- --case session-basic --trials 1 --update-baseline --yes");
  });

  it("caso sem baseline é só aviso", async () => {
    await writeBaseline(tmp);
    const result = await runCheck(["--baselines", tmp]);
    expect(result.text).toContain("new case honesty-stalled has no live baseline yet");
  });

  it("--accept registra o motivo e depois a checagem passa", async () => {
    const path = await writeBaseline(tmp, { combined: "0000000000000000" });
    expect((await runCheck(["--baselines", tmp, "--accept", "renomeei um comentário"])).code).toBe(0);
    const saved = JSON.parse(await readFile(path, "utf8")) as { acceptedChanges: { reason: string; fromCombined: string }[] };
    expect(saved.acceptedChanges).toHaveLength(1);
    expect(saved.acceptedChanges[0]).toMatchObject({ reason: "renomeei um comentário", fromCombined: "0000000000000000" });
    expect((await runCheck(["--baselines", tmp])).code).toBe(0);
  });

  it("--accept recusa motivo curto", async () => {
    const path = await writeBaseline(tmp, { combined: "0000000000000000" });
    expect((await runCheck(["--baselines", tmp, "--accept", "ok"])).code).toBe(2);
    expect(JSON.parse(await readFile(path, "utf8")).fingerprint.combined).toBe("0000000000000000");
  });
});
