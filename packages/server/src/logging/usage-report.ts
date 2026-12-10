import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { runRecordSchema } from "@tino/core";
import type { RunRecord } from "@tino/core";

const FIELDS = ["inputTokens", "outputTokens", "cacheReadInputTokens", "cacheCreationInputTokens"] as const;

type Stat = { mean: number; median: number };
type Group = {
  kind: RunRecord["kind"];
  model: string;
  runs: number;
  /** Execuções sem nenhum token no registro (erro ou interrupção antes do `result`): ficam fora das médias. */
  withoutUsage: number;
  measured: number;
  tokens: Record<(typeof FIELDS)[number], Stat>;
  /** Custo estimado pelo SDK nas execuções medidas que o informaram. */
  cost: { runs: number; total: number; mean: number; median: number };
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return 0;
  return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}
const mean = (values: number[]) => (values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length);
const stat = (values: number[]): Stat => ({ mean: mean(values), median: median(values) });
const hasUsage = (run: RunRecord) => FIELDS.some((field) => run.usage[field] > 0);

/** Agrupa por tipo de execução e modelo. Média e mediana só valem para execuções com uso registrado. */
export function summarizeRuns(records: RunRecord[]): Group[] {
  const buckets = new Map<string, RunRecord[]>();
  for (const record of records) {
    const key = `${record.kind}\u0000${record.model ?? "(sem modelo)"}`;
    buckets.set(key, [...(buckets.get(key) ?? []), record]);
  }
  return [...buckets.entries()]
    .map(([key, runs]): Group => {
      const [kind, model] = key.split("\u0000") as [RunRecord["kind"], string];
      const measured = runs.filter(hasUsage);
      const costs = measured.map((run) => run.costUsdEstimate).filter((cost): cost is number => cost !== null);
      return {
        kind,
        model,
        runs: runs.length,
        withoutUsage: runs.length - measured.length,
        measured: measured.length,
        tokens: {
          inputTokens: stat(measured.map((run) => run.usage.inputTokens)),
          outputTokens: stat(measured.map((run) => run.usage.outputTokens)),
          cacheReadInputTokens: stat(measured.map((run) => run.usage.cacheReadInputTokens)),
          cacheCreationInputTokens: stat(measured.map((run) => run.usage.cacheCreationInputTokens)),
        },
        cost: { runs: costs.length, total: costs.reduce((a, b) => a + b, 0), ...stat(costs) },
      };
    })
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.model.localeCompare(b.model));
}

/** Lê os `agent-runs-*.jsonl` da pasta (todos, ou só o de `month`, no formato AAAA-MM). Linha que não passa no esquema é contada, não derruba o relatório. */
export async function readRunLogs(dir: string, month?: string): Promise<{ records: RunRecord[]; files: number; invalidLines: number }> {
  let names: string[];
  try {
    names = (await readdir(dir)).filter((name) => /^agent-runs-\d{4}-\d{2}\.jsonl$/.test(name) && (month === undefined || name === `agent-runs-${month}.jsonl`)).sort();
  } catch (error) {
    // Só pasta que ainda não existe é "sem registros"; permissão negada e afins precisam aparecer.
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return { records: [], files: 0, invalidLines: 0 };
    throw error;
  }
  const records: RunRecord[] = [];
  let invalidLines = 0;
  for (const name of names) {
    for (const line of (await readFile(join(dir, name), "utf8")).split("\n")) {
      if (line.trim() === "") continue;
      try {
        const parsed = runRecordSchema.safeParse(JSON.parse(line));
        if (parsed.success) records.push(parsed.data);
        else invalidLines += 1;
      } catch {
        invalidLines += 1;
      }
    }
  }
  return { records, files: names.length, invalidLines };
}

const num = (value: number) => Math.round(value).toLocaleString("en-US");
const usd = (value: number) => `US$ ${value.toFixed(4)}`;

export function renderUsageReport(input: { dir: string; files: number; invalidLines: number; groups: Group[] }): string {
  const { groups } = input;
  const total = groups.reduce((sum, g) => sum + g.runs, 0);
  const lines = [
    `# Gasto de tokens (${input.dir})`,
    "",
    `- ${total} execução(ões) em ${input.files} arquivo(s)${input.invalidLines > 0 ? `, ${input.invalidLines} linha(s) ilegível(is) ignorada(s)` : ""}`,
    "- Custo é ESTIMATIVA do SDK por execução, não a cobrança da sua assinatura.",
    "- Médias e medianas usam só execuções com tokens registrados. Execução interrompida ou com erro costuma vir zerada (o uso só é lido no resultado final) e é contada à parte.",
  ];
  if (total === 0) return `${[...lines, "", "Nenhum registro encontrado."].join("\n")}\n`;
  for (const g of groups) {
    const t = g.tokens;
    lines.push(
      "",
      `## ${g.kind} / ${g.model}`,
      "",
      `Execuções: ${g.runs} (${g.measured} com uso, ${g.withoutUsage} sem uso registrado)`,
      "",
      "| Token | Média | Mediana |",
      "| --- | --- | --- |",
      `| entrada | ${num(t.inputTokens.mean)} | ${num(t.inputTokens.median)} |`,
      `| saída | ${num(t.outputTokens.mean)} | ${num(t.outputTokens.median)} |`,
      `| cache lido | ${num(t.cacheReadInputTokens.mean)} | ${num(t.cacheReadInputTokens.median)} |`,
      `| cache criado | ${num(t.cacheCreationInputTokens.mean)} | ${num(t.cacheCreationInputTokens.median)} |`,
      "",
      g.cost.runs === 0 ? "Custo estimado: sem dado" : `Custo estimado: total ${usd(g.cost.total)}, média ${usd(g.cost.mean)}, mediana ${usd(g.cost.median)} (${g.cost.runs} execução(ões))`,
    );
  }
  return `${lines.join("\n")}\n`;
}
