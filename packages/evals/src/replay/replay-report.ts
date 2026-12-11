import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { evalReportSchema } from "@tino/core";
import { z } from "zod";
import { loadCases } from "../cases/load-cases.ts";
import { replyGraders } from "../graders/reply.ts";

const argsSchema = z.object({
  report: z.string().min(1),
  case: z.string().min(1),
});

const reportSchema = evalReportSchema.pick({ schemaVersion: true, cases: true });
const usage = 'npm run eval:replay -- --report "<report.json>" --case <id>';

export async function runReplayReport(argv: string[], out: (line: string) => void = console.log): Promise<number> {
  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        report: { type: "string" },
        case: { type: "string" },
      },
    });
    const args = argsSchema.parse(values);
    const report = reportSchema.parse(JSON.parse(await readFile(args.report, "utf8")));
    const recorded = report.cases.filter(({ id }) => id === args.case);
    if (recorded.length !== 1) throw new Error(`Esperado um registro de "${args.case}" no relatório, encontrados ${recorded.length}.`);
    const kase = (await loadCases()).find(({ id }) => id === args.case);
    if (!kase) throw new Error(`Caso "${args.case}" ausente nos YAML atuais.`);

    const trials = recorded[0]!.trials;
    if (new Set(trials.map(({ index }) => index)).size !== trials.length) throw new Error("O relatório repete o índice de uma tentativa.");

    const checks = kase.expect.code.flatMap(({ grader, ...params }) => {
      const check = replyGraders.find(({ name }) => name === grader);
      if (!check || params.on === "rationale") {
        out(`Fora do replay de texto: ${grader}.`);
        return [];
      }
      return [{ check, params }];
    });
    const judges = kase.expect.judge.map(({ rubric }) => rubric);
    if (judges.length > 0) out(`Juiz de modelo omitido: ${judges.join(", ")}.`);
    out(`Replay de "${kase.id}" com as asserções de texto atuais. Sem chamadas ao modelo.`);

    let checked = 0;
    let failed = 0;
    for (const { index, status, reply } of trials) {
      if (status === "errored" || status === "skipped") {
        out(`Tentativa ${index}: ${status} no relatório, sem replay.`);
        continue;
      }
      for (const { check, params } of checks) {
        const result = check.run({ replyText: reply, draft: null }, params, kase);
        checked += 1;
        if (!result.pass) failed += 1;
        out(`Tentativa ${index}: ${result.pass ? "PASSOU" : "FALHOU"} ${result.name} (${result.detail}).`);
      }
    }
    out(`${checked} verificações de texto executadas, ${failed} falharam.`);
    if (checked === 0) return 2;
    return failed > 0 ? 1 : 0;
  } catch (error) {
    out(error instanceof Error ? error.message : String(error));
    out(usage);
    return 2;
  }
}

if (import.meta.main) process.exitCode = await runReplayReport(process.argv.slice(2));
