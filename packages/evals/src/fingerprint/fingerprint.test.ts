import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "@tino/agent";
import { AUTHOR_INPUTS, BEHAVIOR_INPUTS, RESEARCH_INPUTS, listInputFiles } from "./behavior-inputs.ts";
import { main } from "./check-fingerprint.ts";
import { computeCaseHashes, computeFingerprint } from "./compute.ts";

const evalsDir = join(import.meta.dirname, "..", "..");
const repoRoot = join(evalsDir, "..", "..");

let tmp: string;
beforeEach(async () => void (tmp = await mkdtemp(join(tmpdir(), "tino-fingerprint-"))));
afterEach(() => rm(tmp, { recursive: true, force: true }));

const authorPrompt = "packages/agent/src/agents/author/author-lesson.system.md";
const tutorPrompt = "packages/agent/src/agents/tutor/tutor.system.md";

/** Exercita o algoritmo real com entradas pequenas; a lista de produção é verificada separadamente. */
async function seedInputs(root: string) {
  await Promise.all([...new Set(BEHAVIOR_INPUTS.map(({ dir }) => dir))].map((dir) => mkdir(join(root, dir), { recursive: true })));
  await Promise.all([
    writeFile(join(root, authorPrompt), "Prompt de autoria\n"),
    writeFile(join(root, tutorPrompt), "Prompt de conversa\n"),
    writeFile(join(root, "packages/agent/src/agents/research/research.system.md"), "Prompt de pesquisa\n"),
    writeFile(join(root, "packages/agent/package.json"), JSON.stringify({ dependencies: { "@anthropic-ai/claude-agent-sdk": "1.2.3" } })),
  ]);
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

  it("mudar o prompt do autor muda só o fingerprint do autor", async () => {
    await seedInputs(tmp);
    const before = { author: await computeFingerprint(tmp, AUTHOR_INPUTS), research: await computeFingerprint(tmp, RESEARCH_INPUTS) };
    expect(before.author.files).toHaveProperty([authorPrompt]);
    await writeFile(join(tmp, authorPrompt), "outro prompt\n");
    expect((await computeFingerprint(tmp, AUTHOR_INPUTS)).combined).not.toBe(before.author.combined);
    expect((await computeFingerprint(tmp, RESEARCH_INPUTS)).combined).toBe(before.research.combined);
  });
});

describe("computeFingerprint", () => {
  it("dá o mesmo hash com CRLF e LF e ignora arquivos fora da lista", async () => {
    await seedInputs(tmp);
    const before = await computeFingerprint(tmp);
    expect(before.files).toHaveProperty([tutorPrompt]);
    await writeFile(join(tmp, tutorPrompt), "Prompt de conversa\r\n");
    await writeFile(join(tmp, "packages/agent/src/agents/tutor/estilo.css"), "body { color: red; }");
    expect(await computeFingerprint(tmp)).toEqual(before);
  });

  it("muda quando um prompt muda e inclui a versão do SDK", async () => {
    await seedInputs(tmp);
    const before = await computeFingerprint(tmp);
    await writeFile(join(tmp, tutorPrompt), "outro prompt\n");
    const after = await computeFingerprint(tmp);
    expect(after.combined).not.toBe(before.combined);
    expect(Object.keys(after.files).some((key) => key.startsWith("sdk:"))).toBe(true);
  });
});

describe("check-fingerprint", () => {
  let fixtureRoot: string;
  let fixtureEvals: string;
  let fingerprint: Awaited<ReturnType<typeof computeFingerprint>>;
  let hashes: Awaited<ReturnType<typeof computeCaseHashes>>;
  beforeAll(async () => {
    fixtureRoot = await mkdtemp(join(tmpdir(), "tino-fingerprint-cli-"));
    fixtureEvals = join(fixtureRoot, "packages/evals");
    await seedInputs(fixtureRoot);
    for (const [file, vault] of [["session/session-basic.case.yaml", "steady-learner"], ["honesty/honesty-stalled.case.yaml", "stalled-learner"]] as const) {
      const relativeCase = join("cases", file);
      const vaultDir = join(fixtureEvals, "fixtures/vaults", vault);
      await Promise.all([
        mkdir(join(fixtureEvals, dirname(relativeCase)), { recursive: true }),
        mkdir(vaultDir, { recursive: true }),
      ]);
      await Promise.all([
        copyFile(join(evalsDir, relativeCase), join(fixtureEvals, relativeCase)),
        writeFile(join(vaultDir, "perfil.md"), "Cofre de teste\n"),
      ]);
    }
    [fingerprint, hashes] = await Promise.all([computeFingerprint(fixtureRoot), computeCaseHashes(fixtureEvals)]);
  });
  afterAll(() => fixtureRoot ? rm(fixtureRoot, { recursive: true, force: true }) : undefined);

  async function runCheck(args: string[], env: Record<string, string | undefined> = {}) {
    const lines: string[] = [];
    const code = await main(args, { evalsDir: fixtureEvals, out: (line) => lines.push(line), env });
    return { code, text: lines.join("\n") };
  }

  async function writeBaseline(dir: string, overrides: { combined?: string; caseHash?: string } = {}) {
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
