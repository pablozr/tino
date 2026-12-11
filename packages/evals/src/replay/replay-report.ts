import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { evalReportSchema } from "@tino/core";
import { z } from "zod";
import { loadCases } from "../cases/load-cases.ts";
import { replyGraders } from "../graders/reply.ts";

const argsSchema = z.object({
  report: z.string().min(1),
  case: z.string().min(1),
  "last-turn-start": z.array(z.string().regex(/^\d+=.+$/s)).default([]),
});

const reportSchema = evalReportSchema.pick({ schemaVersion: true, cases: true });
const usage = 'npm run eval:replay -- --report "<report.json>" --case <id> [--last-turn-start "0=Início literal do turno"]';

export async function runReplayReport(argv: string[], out: (line: string) => void = console.log): Promise<number> {
  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        report: { type: "string" },
        case: { type: "string" },
        "last-turn-start": { type: "string", multiple: true },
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
    const markers = new Map<number, string>();
    for (const entry of args["last-turn-start"]) {
      const separator = entry.indexOf("=");
      const index = Number(entry.slice(0, separator));
      if (markers.has(index) || !trials.some((trial) => trial.index === index && (trial.status === "passed" || trial.status === "failed"))) {
        throw new Error(`Marcador repetido ou tentativa indisponível: ${index}.`);
      }
      markers.set(index, entry.slice(separator + 1));
    }

    const checks = kase.expect.code.flatMap(({ grader, ...params }) => {
      const check = replyGraders.find(({ name }) => name === grader);
      if (!check || params.on === "rationale") {
        out(`Fora do replay de texto: ${grader}.`);
        return [];
      }
      return [{ check, params, lastTurn: params.on === "last-turn" || params.lastTurn === true }];
    });
    const judges = kase.expect.judge.map(({ rubric }) => rubric);
    if (judges.length > 0) out(`Juiz de modelo omitido: ${judges.join(", ")}.`);
    out(`Replay de "${kase.id}" com as asserções de texto atuais. Sem chamadas ao modelo.`);

    let checked = 0;
    let failed = 0;
    let missing = 0;
    for (const { index, status, reply } of trials) {
      if (status === "errored" || status === "skipped") {
        out(`Tentativa ${index}: ${status} no relatório, sem replay.`);
        continue;
      }
      const marker = markers.get(index);
      let lastReplyText: string | undefined;
      if (marker !== undefined) {
        const boundary = `\n\n${marker}`;
        const first = reply.indexOf(boundary);
        const startsAtZero = reply.startsWith(marker);
        if (first !== reply.lastIndexOf(boundary) || (first >= 0 && startsAtZero) || (first < 0 && !startsAtZero)) {
          throw new Error(`Tentativa ${index}: marcador ausente ou ambíguo no começo dos blocos de resposta.`);
        }
        lastReplyText = reply.slice(startsAtZero ? 0 : first + 2);
      }
      for (const { check, params, lastTurn } of checks) {
        if (lastTurn && lastReplyText === undefined) {
          missing += 1;
          out(`Tentativa ${index}: ${check.name} não verificável sem limite de turno. Use --last-turn-start "${index}=…".`);
          continue;
        }
        const result = check.run({ replyText: reply, draft: null, ...(lastReplyText === undefined ? {} : { lastReplyText }) }, params, kase);
        checked += 1;
        if (!result.pass) failed += 1;
        out(`Tentativa ${index}: ${result.pass ? "PASSOU" : "FALHOU"} ${result.name} (${result.detail}).`);
      }
    }
    out(`${checked} verificações de texto executadas, ${failed} falharam, ${missing} sem limite de turno.`);
    if (checked === 0 || missing > 0) return 2;
    return failed > 0 ? 1 : 0;
  } catch (error) {
    out(error instanceof Error ? error.message : String(error));
    out(usage);
    return 2;
  }
}

if (import.meta.main) process.exitCode = await runReplayReport(process.argv.slice(2));
