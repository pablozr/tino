import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { evalBaselineSchema } from "@tino/core";
import { planBudget, selectCases } from "../cli/budget.ts";
import { loadCases } from "../cases/load-cases.ts";
import { readGit } from "../report/write-report.ts";
import { computeCaseHashes, computeFingerprint } from "./compute.ts";

const MIN_REASON = 10;

/**
 * Compara o comportamento atual do orientador com cada baseline ao vivo. Saída: 0 tudo igual, sem baseline, ou
 * mudança em execução local (só avisa); 1 comportamento ou caso mudou sem nova baseline com `--strict` ou `CI`
 * definido; 2 uso incorreto.
 */
export async function main(
  argv: string[],
  overrides: { evalsDir?: string; out?: (line: string) => void; env?: Record<string, string | undefined> } = {},
): Promise<number> {
  const evalsDir = overrides.evalsDir ?? join(import.meta.dirname, "..", "..");
  const repoRoot = join(evalsDir, "..", "..");
  const out = overrides.out ?? console.log;
  const env = overrides.env ?? process.env;
  const { values } = parseArgs({ args: argv, options: { baselines: { type: "string" }, print: { type: "boolean" }, accept: { type: "string" }, strict: { type: "boolean" } } });
  const strict = values.strict === true || env.CI !== undefined;
  const baselinesDir = values.baselines ?? join(evalsDir, "baselines");
  if (values.accept !== undefined && values.accept.trim().length < MIN_REASON) {
    out(`--accept pede um motivo com pelo menos ${MIN_REASON} caracteres.`);
    return 2;
  }

  const current = await computeFingerprint(repoRoot);
  if (values.print) {
    out(`combined ${current.combined}`);
    for (const [path, hash] of Object.entries(current.files)) out(`${hash}  ${path}`);
  }

  const names = (await readdir(baselinesDir).catch(() => [])).filter((name) => name.endsWith(".json")).sort();
  if (names.length === 0) {
    out("eval-fingerprint: no live baseline yet (EV13 pending); skipping");
    return 0;
  }

  const caseHashes = await computeCaseHashes(evalsDir);
  const cases = await loadCases({ casesDir: join(evalsDir, "cases"), fixturesDir: join(evalsDir, "fixtures", "vaults") });
  let drift = false;
  for (const name of names) {
    const path = join(baselinesDir, name);
    const baseline = evalBaselineSchema.parse(JSON.parse(await readFile(path, "utf8")));
    const label = `packages/evals/baselines/${name}`;

    if (baseline.fingerprint.combined !== current.combined) {
      if (values.accept !== undefined) {
        baseline.acceptedChanges.push({ at: new Date().toISOString(), commit: readGit(repoRoot).commit, reason: values.accept.trim(), fromCombined: baseline.fingerprint.combined, toCombined: current.combined });
        baseline.fingerprint = current;
        await writeFile(path, `${JSON.stringify(baseline, null, 2)}\n`);
        out(`eval-fingerprint: change accepted in ${label}: ${values.accept.trim()}`);
        continue;
      }
      drift = true;
      const before = baseline.fingerprint.files;
      const changed = [
        ...Object.keys(current.files).filter((file) => before[file] !== undefined && before[file] !== current.files[file]).map((file) => `  ~ ${file}`),
        ...Object.keys(current.files).filter((file) => before[file] === undefined).map((file) => `  + ${file}`),
        ...Object.keys(before).filter((file) => current.files[file] === undefined).map((file) => `  - ${file}`),
      ];
      const budget = planBudget(selectCases(cases, { suite: baseline.suite, cases: [] }), baseline.trials, { adaptive: true });
      out(`eval-fingerprint: agent behavior changed since baseline ${label} (commit ${baseline.commit}).`);
      out("Changed inputs:");
      for (const line of changed) out(line);
      out(`Re-run the live evals and commit the new baseline (spends your Claude subscription, ~${budget.minimum}–${budget.nominal} calls):`);
      out(`  npm run eval -- --suite ${baseline.suite} --trials ${baseline.trials} --update-baseline --yes`);
      out("If the change cannot affect the agent (comment, rename), record it instead (ask the project owner first):");
      out('  npm run eval:fingerprint -- --accept "<reason>"');
    }

    for (const [id, saved] of Object.entries(baseline.cases)) {
      const hash = caseHashes[id];
      if (hash === undefined) out(`eval-fingerprint: case ${id} was removed since ${label}`);
      else if (hash !== saved.caseHash) {
        drift = true;
        out(`eval-fingerprint: case ${id} (or its vault fixture) changed since ${label}.`);
        out(`  npm run eval -- --case ${id} --trials ${baseline.trials} --update-baseline --yes`);
      }
    }
    for (const kase of selectCases(cases, { suite: baseline.suite, cases: [] })) {
      if (baseline.cases[kase.id] === undefined) out(`eval-fingerprint: new case ${kase.id} has no live baseline yet (free checks still run)`);
    }
  }
  if (!drift) {
    out("eval-fingerprint: ok");
    return 0;
  }
  if (strict) return 1;
  out("eval-fingerprint: warning only (local run). CI fails until the baseline is updated; run `npm run check:evals:strict` to fail here too.");
  return 0;
}
