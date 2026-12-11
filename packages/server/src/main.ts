import { loadConfig, vaultHash } from "./config/load-config.ts";
import { compose } from "./compose.ts";
import { linkToParent } from "./lifecycle/parent-link.ts";
import { checkPortOccupant } from "./lifecycle/port-occupant.ts";

const SHUTDOWN_LIMIT_MS = 1500;
const log = (message: string) => console.error(`${new Date().toISOString()} ${message}`);

const config = loadConfig(process.argv.slice(2), process.env);
if (!config.ok) {
  log(`configuração inválida: ${config.error.message}`);
  process.exit(2);
}

const server = compose(config.value, log);
try {
  await server.start();
} catch (err) {
  if (err instanceof Error && "code" in err && err.code === "EADDRINUSE") {
    const occupant = await checkPortOccupant({ fetch, port: config.value.port, vaultHash: vaultHash(config.value.dataDir) });
    if (occupant === "other-vault") {
      log(`porta ${config.value.port} ocupada por outro Tino com outro cofre`);
      process.exit(4);
    }
    log(`porta ${config.value.port} ocupada`);
    process.exit(3);
  }
  log(`não foi possível iniciar: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
log(`listening ${config.value.port} pid=${process.pid}`);

let stopping = false;
function shutdown(): void {
  if (stopping) return;
  stopping = true;
  setTimeout(() => process.exit(0), SHUTDOWN_LIMIT_MS).unref();
  server.stop().then(
    () => process.exit(0),
    (err: unknown) => {
      log(`erro ao desligar: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    },
  );
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
linkToParent({ parent: config.value.parent, stdin: process.stdin, parentPort: (process as { parentPort?: { on(event: "message", listener: (message: unknown) => void): void } }).parentPort, shutdown });
