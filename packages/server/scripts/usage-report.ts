import { loadConfig } from "../src/config/load-config.ts";
import { readRunLogs, renderUsageReport, summarizeRuns } from "../src/logging/usage-report.ts";

// Só leitura. A pasta segue a mesma regra do servidor: --log-dir, depois TINO_LOG_DIR, depois %LOCALAPPDATA%\Tino\logs.
const config = loadConfig(process.argv.slice(2), process.env);
if (!config.ok) {
  console.error(`configuração inválida: ${config.error.message}`);
  process.exit(2);
}

const { records, files, invalidLines } = await readRunLogs(config.value.logDir);
console.log(renderUsageReport({ dir: config.value.logDir, files, invalidLines, groups: summarizeRuns(records) }));
