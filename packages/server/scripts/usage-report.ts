import { loadConfig } from "../src/config/load-config.ts";
import { readRunLogs, renderUsageReport, summarizeRuns } from "../src/logging/usage-report.ts";

// Só leitura. A pasta segue a mesma regra do servidor: --log-dir, depois TINO_LOG_DIR, depois %LOCALAPPDATA%\Tino\logs.
// --month AAAA-MM (opcional) não é do servidor: sai dos argumentos antes de eles irem para loadConfig.
const args = process.argv.slice(2);
let month: string | undefined;
const at = args.findIndex((arg) => arg === "--month" || arg.startsWith("--month="));
if (at !== -1) {
  const inline = args[at]!.startsWith("--month=");
  month = inline ? args[at]!.slice("--month=".length) : args[at + 1];
  args.splice(at, inline ? 1 : 2);
  if (month === undefined || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    console.error("--month precisa estar no formato AAAA-MM, por exemplo 2026-12");
    process.exit(2);
  }
}
const config = loadConfig(args, process.env);
if (!config.ok) {
  console.error(`configuração inválida: ${config.error.message}`);
  process.exit(2);
}

try {
  const { records, files, invalidLines } = await readRunLogs(config.value.logDir, month);
  const dir = month === undefined ? config.value.logDir : `${config.value.logDir}, mês ${month}`;
  console.log(renderUsageReport({ dir, files, invalidLines, groups: summarizeRuns(records) }));
} catch (error) {
  console.error(`não consegui ler a pasta de logs: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
