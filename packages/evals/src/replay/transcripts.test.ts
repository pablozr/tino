import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "@tino/agent";
import { loadCases } from "../cases/load-cases.ts";
import { runCase } from "../run/run-case.ts";
import { createReplayQueryFn } from "./replay-query.ts";
import { parseTranscript } from "./transcript.ts";

const fixturesDir = join(import.meta.dirname, "..", "..", "fixtures");
const transcriptsDir = join(fixturesDir, "transcripts");
const files = (await readdir(transcriptsDir)).filter((name) => name.endsWith(".jsonl"));
const cases = await loadCases();

describe("transcrições gravadas", () => {
  for (const kase of cases.filter((candidate) => candidate.replay && !files.includes(`${candidate.id}.jsonl`))) {
    it.todo(`${kase.id}: record with npm run eval -- --case ${kase.id} --record`);
  }

  it.each(files)("%s passa nos corretores de código contra as ferramentas atuais", async (file) => {
    const text = await readFile(join(transcriptsDir, file), "utf8");
    const transcript = parseTranscript(text);
    const kase = cases.find((candidate) => candidate.id === transcript.header.caseId);
    expect(kase, `caso ${transcript.header.caseId}`).toBeDefined();
    if (!kase) return;

    const replay = createReplayQueryFn(transcript);
    const result = await runCase({ kase, trials: 1, fixturesDir: join(fixturesDir, "vaults"), models: DEFAULT_MODELS, queryFnFor: () => replay.queryFn, env: {} });
    const failed = result.trials[0]?.graders.filter((grader) => !grader.pass && grader.name !== "within-limits").map((grader) => `${grader.name}: ${grader.detail}`);
    const hint = `regrave com: npm run eval -- --case ${kase.id} --record`;
    expect(failed, hint).toEqual([]);
    expect(replay.drift, hint).toEqual([]);
  });

  it.each(files)("%s não vaza caminhos, credenciais nem ids de sessão", async (file) => {
    const text = await readFile(join(transcriptsDir, file), "utf8");
    expect(text).not.toMatch(/[A-Za-z]:\\\\?Users\\\\?|credential_expires_at|session_id/);
  });
});
