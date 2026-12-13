import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { createServerSupervisor } from "./server-supervisor";

function fakeChild(pid: number | null = 4242) {
  const emitter = new EventEmitter();
  const messages: unknown[] = [];
  const child = {
    pid: pid ?? undefined,
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    postMessage: (message: unknown) => {
      messages.push(message);
    },
    kill: vi.fn(() => {
      emitter.emit("exit", 1);
      return true;
    }),
    on: (event: "exit", listener: (code: number) => void) => emitter.on(event, listener),
  };
  return { child, messages, exit: (code: number) => emitter.emit("exit", code) };
}

function healthFetch(body: unknown | null) {
  return vi.fn(async () => {
    if (body === null) throw new Error("ECONNREFUSED");
    return { json: async () => body } as Response;
  }) as unknown as typeof fetch;
}

const waitFor = async (check: () => boolean) => {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 5));
  expect(check()).toBe(true);
};

function setup(options: { fetch: typeof fetch; child?: ReturnType<typeof fakeChild>; probeTimeoutMs?: number; captureDevOutput?: boolean }) {
  const fake = options.child ?? fakeChild();
  const states: string[] = [];
  const fork = vi.fn(() => fake.child);
  const dir = mkdtempSync(join(tmpdir(), "tino-desktop-"));
  const logFile = join(dir, "logs", "server.log");
  const supervisor = createServerSupervisor({
    fork,
    fetch: options.fetch,
    entry: "main.ts",
    args: ["--tutor", "fake"],
    port: 47821,
    logFile,
    captureDevOutput: options.captureDevOutput,
    onState: (state) => states.push(state),
    pingMs: 10,
    pollMs: 5,
    readyTimeoutMs: 100,
    stopTimeoutMs: 30,
    probeTimeoutMs: options.probeTimeoutMs,
  });
  onTestFinished(async () => {
    try {
      await supervisor.stop();
    } finally {
      await rm(dir, { recursive: true, force: true, maxRetries: 3 });
    }
  });
  return { ...fake, fork, states, supervisor, logFile };
}

describe("createServerSupervisor", () => {
  afterEach(() => vi.restoreAllMocks());

  it("não abre a interface sem PID nem resposta de saúde", async () => {
    const t = setup({ fetch: healthFetch(null), child: fakeChild(null) });
    t.supervisor.start();
    await waitFor(() => t.states.includes("crashed"));
    expect(t.states).toEqual(["starting", "crashed"]);
  });

  it("permite tentar de novo se nem foi possível criar o processo", () => {
    const t = setup({ fetch: healthFetch(null) });
    const output = vi.spyOn(console, "error").mockImplementation(() => {});
    t.fork.mockImplementationOnce(() => { throw new Error("fork"); });
    t.supervisor.start();
    expect(t.states).toEqual(["crashed"]);
    expect(output).not.toHaveBeenCalled();
    expect(readFileSync(t.logFile, "utf8")).toMatch(/^\S+ crashed\n$/);
    t.supervisor.start();
    expect(t.states).toEqual(["crashed", "starting"]);
    t.exit(1);
  });

  it("sobe o filho com --parent utility e fica pronto quando o /health é do filho", async () => {
    const t = setup({ fetch: healthFetch({ app: "tino", pid: 4242 }) });
    t.supervisor.start();
    await waitFor(() => t.states.includes("ready"));
    expect(t.states).toEqual(["starting", "ready"]);
    expect(t.fork).toHaveBeenCalledWith("main.ts", ["--tutor", "fake", "--parent", "utility"], expect.objectContaining({ stdio: "pipe" }));
    await t.supervisor.stop();
  });

  it("manda ping enquanto roda e shutdown ao parar", async () => {
    const t = setup({ fetch: healthFetch({ app: "tino", pid: 4242 }) });
    t.supervisor.start();
    await waitFor(() => t.messages.length >= 2);
    const stopped = t.supervisor.stop();
    t.exit(0);
    await stopped;
    expect(t.messages[0]).toEqual({ type: "ping" });
    expect(t.messages.at(-1)).toEqual({ type: "shutdown" });
    expect(t.states.at(-1)).toBe("stopped");
  });

  it("mata o filho que não sai depois do shutdown", async () => {
    const t = setup({ fetch: healthFetch({ app: "tino", pid: 4242 }) });
    t.supervisor.start();
    await waitFor(() => t.states.includes("ready"));
    await t.supervisor.stop();
    expect(t.child.kill).toHaveBeenCalledOnce();
  });

  it("filho que sai com 3 e porta com outro Tino vira reused", async () => {
    const t = setup({ fetch: healthFetch({ app: "tino", pid: 999 }) });
    t.supervisor.start();
    t.exit(3);
    await waitFor(() => t.states.includes("reused"));
    await t.supervisor.stop();
    expect(t.child.kill).not.toHaveBeenCalled();
  });

  it("filho que sai com 3 e porta com outra coisa vira port-busy", async () => {
    const t = setup({ fetch: healthFetch(null) });
    t.supervisor.start();
    t.exit(3);
    await waitFor(() => t.states.includes("port-busy"));
  });

  it("filho que sai com 3 e porta com programa que não responde vira port-busy pelo tempo limite", async () => {
    const silent = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason))),
    ) as unknown as typeof fetch;
    const t = setup({ fetch: silent, probeTimeoutMs: 20 });
    t.supervisor.start();
    t.exit(3);
    await waitFor(() => t.states.includes("port-busy"));
    expect(t.states).toEqual(["starting", "port-busy"]);
  });

  it("filho que sai com 4 (outro Tino com outro cofre) vira port-busy, sem reaproveitar", async () => {
    const t = setup({ fetch: healthFetch({ app: "tino", pid: 999 }) });
    t.supervisor.start();
    t.exit(4);
    await waitFor(() => t.states.includes("port-busy"));
    expect(t.states).not.toContain("reused");
  });

  it("qualquer outra saída vira crashed e retry sobe de novo", async () => {
    const t = setup({ fetch: healthFetch(null) });
    t.supervisor.start();
    t.exit(1);
    await waitFor(() => t.states.includes("crashed"));
    t.supervisor.start();
    expect(t.fork).toHaveBeenCalledTimes(2);
  });

  it("vira crashed e mata o filho que nunca responde", async () => {
    const t = setup({ fetch: healthFetch(null) });
    t.supervisor.start();
    await waitFor(() => t.states.includes("crashed"));
    expect(t.child.kill).toHaveBeenCalledOnce();
  });

  it("instalado, registra estados sem o texto do aluno nem segredos enviados pelos dois canais", async () => {
    const t = setup({ fetch: healthFetch({ app: "tino", pid: 4242 }) });
    t.supervisor.start();
    t.child.stdout.write("Minha aula de português: redação particular\n");
    t.child.stderr.write("Authorization: Bearer segredo-ficticio\n");
    await waitFor(() => t.states.includes("ready"));
    const stopped = t.supervisor.stop();
    t.exit(0);
    await stopped;
    const log = readFileSync(t.logFile, "utf8");
    expect(log).not.toMatch(/redação|segredo-ficticio/);
    expect(log.replace(/^\S+ /gm, "")).toBe("starting\nready\nstopped\n");
  });

  it("em desenvolvimento, copia stdout e stderr do filho para o arquivo de log", async () => {
    const t = setup({ fetch: healthFetch({ app: "tino", pid: 4242 }), captureDevOutput: true });
    t.supervisor.start();
    t.child.stdout.write("linha-um\n");
    t.child.stderr.write("linha-dois\n");
    await waitFor(() => t.states.includes("ready"));
    const stopped = t.supervisor.stop();
    t.exit(0);
    await stopped;
    await waitFor(() => /linha-um[\s\S]*linha-dois|linha-dois[\s\S]*linha-um/.test(readFileSync(t.logFile, "utf8")));
  });
});
