import { z } from "zod";

const PING_TIMEOUT_MS = 20_000;

const parentMessageSchema = z.object({ data: z.object({ type: z.enum(["ping", "shutdown"]) }) });

/** `process.parentPort` existe só dentro de um utilityProcess do Electron. */
type ParentPort = { on(event: "message", listener: (message: unknown) => void): void };

/** Encerra o servidor quando quem o iniciou some: stdin fecha, ou o app para de mandar ping. */
export function linkToParent(deps: { parent: "utility" | "stdin" | "none"; stdin: NodeJS.ReadableStream; parentPort: ParentPort | undefined; shutdown: () => void; pingTimeoutMs?: number }): { stop(): void } {
  const { parent, stdin, parentPort, shutdown } = deps;
  if (parent === "stdin") {
    stdin.on("end", shutdown);
    stdin.resume();
    return { stop: () => {} };
  }
  if (parent === "utility" && parentPort) {
    const timeoutMs = deps.pingTimeoutMs ?? PING_TIMEOUT_MS;
    let timer = setTimeout(shutdown, timeoutMs);
    timer.unref();
    parentPort.on("message", (raw) => {
      const parsed = parentMessageSchema.safeParse(raw);
      if (!parsed.success) return;
      if (parsed.data.data.type === "shutdown") return shutdown();
      clearTimeout(timer);
      timer = setTimeout(shutdown, timeoutMs);
      timer.unref();
    });
    return { stop: () => clearTimeout(timer) };
  }
  return { stop: () => {} };
}
