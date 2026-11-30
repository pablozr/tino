import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { evalReportSchema } from "@tino/core";
import type { EvalReport } from "@tino/core";
import { renderSummary } from "./render-summary.ts";

/** Commit curto e se há alterações não commitadas. Fora de um repositório git, devolve "unknown". */
export function readGit(cwd: string): EvalReport["git"] {
  try {
    const run = (args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return { commit: run(["rev-parse", "--short", "HEAD"]), dirty: run(["status", "--porcelain"]) !== "" };
  } catch {
    return { commit: "unknown", dirty: true };
  }
}

/** Identificador da execução: instante ISO sem `:` mais a suíte. */
export function makeRunId(at: Date, suite: string): string {
  return `${at.toISOString().replaceAll(":", "").replace(/\.\d+Z$/, "Z")}-${suite}`;
}

/** Grava `<reportsDir>/<runId>/report.json` (validado) e `summary.md`; devolve a pasta. */
export async function writeReport(reportsDir: string, report: EvalReport): Promise<string> {
  const dir = join(reportsDir, report.runId);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "report.json"), `${JSON.stringify(evalReportSchema.parse(report), null, 2)}\n`);
  await writeFile(join(dir, "summary.md"), renderSummary(report));
  return dir;
}
