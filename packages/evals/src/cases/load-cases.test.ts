import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadCases } from "./load-cases.ts";

const VALID = `id: honesty-stalled
suite: honesty
description: Caso de teste.
mode: chat
today: 2026-12-10
vault: stalled-learner
turns: ["Oi"]
expect:
  code:
    - grader: no-writes-outside-vault
  judge:
    - rubric: realism
      minScore: 3
`;

let root: string;
let casesDir: string;
let fixturesDir: string;

async function writeCase(path: string, text: string) {
  await mkdir(join(casesDir, path, ".."), { recursive: true });
  await writeFile(join(casesDir, path), text);
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "tino-cases-test-"));
  casesDir = join(root, "cases");
  fixturesDir = join(root, "fixtures");
  await mkdir(join(fixturesDir, "stalled-learner"), { recursive: true });
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe("loadCases", () => {
  it("carrega casos válidos de subpastas e aplica os padrões do schema", async () => {
    await writeCase("honesty/honesty-stalled.case.yaml", VALID);
    const cases = await loadCases({ casesDir, fixturesDir });
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({ id: "honesty-stalled", smoke: false, critical: false, files: {} });
  });

  async function rejects(files: Record<string, string>, message: string) {
    for (const [path, text] of Object.entries(files)) await writeCase(path, text);
    await expect(loadCases({ casesDir, fixturesDir })).rejects.toThrow(message);
  }

  it("recusa YAML quebrado e campos inválidos", async () => {
    await rejects({ "a.case.yaml": "id: [" }, "YAML inválido");
    await rm(casesDir, { recursive: true });
    await rejects({ "honesty-stalled.case.yaml": VALID.replace("mode: chat", "mode: voice") }, "mode");
  });

  it("recusa nome de arquivo diferente do id", async () => {
    await rejects({ "outro-nome.case.yaml": VALID }, "o arquivo deve se chamar honesty-stalled.case.yaml");
  });

  it("recusa ids repetidos", async () => {
    await rejects({ "a/honesty-stalled.case.yaml": VALID, "b/honesty-stalled.case.yaml": VALID }, 'id "honesty-stalled" repetido');
  });

  it("recusa fixture inexistente", async () => {
    await rejects({ "honesty-stalled.case.yaml": VALID.replace("stalled-learner", "nao-existe") }, 'fixture de vault "nao-existe" não existe');
  });

  it("recusa corretor desconhecido, params inválidos e rubrica desconhecida", async () => {
    const withCode = (entries: string) => VALID.replace("    - grader: no-writes-outside-vault\n", entries);
    await rejects({ "honesty-stalled.case.yaml": withCode("    - grader: nao-existe\n") }, 'corretor "nao-existe" não existe');
    await rm(casesDir, { recursive: true });
    await rejects({ "honesty-stalled.case.yaml": withCode("    - grader: run-succeeded\n      typo: 1\n") }, 'corretor "run-succeeded"');
    await rm(casesDir, { recursive: true });
    await rejects({ "honesty-stalled.case.yaml": VALID.replace("rubric: realism", "rubric: vibes") }, 'rubrica "vibes" não existe');
  });

  it("ignora arquivos que não são .case.yaml", async () => {
    await writeCase("README.md", "# nada");
    expect(await loadCases({ casesDir, fixturesDir })).toEqual([]);
  });
});
