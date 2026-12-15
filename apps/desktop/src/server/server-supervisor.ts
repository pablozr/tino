import { createWriteStream, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";
import { logServerState, type SERVER_STATES } from "./diagnostic-log";

export { SERVER_STATES } from "./diagnostic-log";

const EXIT_PORT_BUSY = 3;
/** Na porta há outro Tino, mas com outro cofre: reaproveitar mostraria os dados de outra pessoa ou pasta. */
const EXIT_OTHER_VAULT = 4;
const healthSchema = z.object({ app: z.literal("tino"), pid: z.number() });

/** O que a casca usa de um `UtilityProcess`; o teste entrega um falso. */
type ServerChild = {
  pid: number | undefined;
  stdout: NodeJS.ReadableStream | null;
  stderr: NodeJS.ReadableStream | null;
  postMessage(message: unknown): void;
  kill(): boolean;
  on(event: "exit", listener: (code: number) => void): unknown;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Sobe o servidor como processo filho, mantém o ping que o `parent-link` exige e conta como está. */
export function createServerSupervisor(deps: {
  fork: (entry: string, args: string[], options: { stdio: "pipe"; env: NodeJS.ProcessEnv; serviceName: string }) => ServerChild;
  fetch: typeof fetch;
  entry: string;
  args: string[];
  port: number;
  logFile: string;
  captureDevOutput?: boolean;
  onState: (state: (typeof SERVER_STATES)[number]) => void;
  pingMs?: number;
  pollMs?: number;
  readyTimeoutMs?: number;
  stopTimeoutMs?: number;
  probeTimeoutMs?: number;
}) {
  const { pingMs = 5000, pollMs = 300, readyTimeoutMs = 30_000, stopTimeoutMs = 3000, probeTimeoutMs = 2000 } = deps;
  let run: { child: ServerChild; stopping: boolean; done: boolean; exited: Promise<void> } | null = null;
  let state: (typeof SERVER_STATES)[number] = "stopped";

  function setState(next: typeof state): void {
    state = next;
    if (!deps.captureDevOutput) logServerState(deps.logFile, next);
    deps.onState(next);
  }

  /** Com tempo limite: um programa que aceita a conexão e não responde não pode prender o estado em `starting`. */
  async function probe(): Promise<z.infer<typeof healthSchema> | null> {
    try {
      const response = await deps.fetch(`http://127.0.0.1:${deps.port}/health`, { signal: AbortSignal.timeout(probeTimeoutMs) });
      const parsed = healthSchema.safeParse(await response.json());
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  async function waitReady(current: NonNullable<typeof run>): Promise<void> {
    const deadline = Date.now() + readyTimeoutMs;
    while (run === current && state === "starting" && Date.now() < deadline) {
      const health = await probe();
      if (run === current && state === "starting" && health && health.pid === current.child.pid) return setState("ready");
      await sleep(pollMs);
    }
    if (run === current && state === "starting") {
      current.stopping = true;
      current.child.kill();
      setState("crashed");
    }
  }

  function start(): void {
    if (run && state !== "crashed" && state !== "port-busy") return;
    let child: ServerChild;
    try {
      if (deps.captureDevOutput) mkdirSync(dirname(deps.logFile), { recursive: true });
      child = deps.fork(deps.entry, [...deps.args, "--parent", "utility"], { stdio: "pipe", env: { ...process.env }, serviceName: "tino-server" });
    } catch (error) {
      if (deps.captureDevOutput) console.error("Falha ao iniciar o servidor local", error);
      return setState("crashed");
    }
    const log = deps.captureDevOutput ? createWriteStream(deps.logFile, { flags: "a" }) : null;
    if (log) {
      log.on("error", (error) => console.error("Falha ao gravar o log do servidor", error));
      child.stdout?.pipe(log, { end: false });
      child.stderr?.pipe(log, { end: false });
    } else {
      // Drenar os dois canais sem gravar o conteúdo nem bloquear o filho.
      child.stdout?.resume();
      child.stderr?.resume();
    }
    const ping = setInterval(() => child.postMessage({ type: "ping" }), pingMs);
    ping.unref();

    const current: NonNullable<typeof run> = { child, stopping: false, done: false, exited: Promise.resolve() };
    current.exited = new Promise<void>((resolve) => {
      child.on("exit", async (code) => {
        current.done = true;
        clearInterval(ping);
        log?.end();
        if (run === current && !current.stopping) {
          if (code === EXIT_OTHER_VAULT) setState("port-busy");
          else if (code === EXIT_PORT_BUSY) setState((await probe()) ? "reused" : "port-busy");
          else setState("crashed");
        }
        resolve();
      });
    });
    run = current;
    setState("starting");
    void waitReady(current);
  }

  async function stop(): Promise<void> {
    const current = run;
    if (!current) return setState("stopped");
    run = null;
    if (!current.done) {
      current.stopping = true;
      current.child.postMessage({ type: "shutdown" });
      await Promise.race([current.exited, sleep(stopTimeoutMs).then(() => current.child.kill())]);
    }
    setState("stopped");
  }

  return { start, stop };
}
