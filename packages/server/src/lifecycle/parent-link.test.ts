import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { linkToParent } from "./parent-link.ts";

afterEach(() => vi.useRealTimers());

function fakePort() {
  let listener: (message: unknown) => void = () => {};
  return { on: (_event: "message", fn: (message: unknown) => void) => void (listener = fn), emit: (message: unknown) => listener(message) };
}

describe("linkToParent", () => {
  it("encerra quando o stdin do pai fecha", () => {
    const stdin = new PassThrough();
    const shutdown = vi.fn();
    linkToParent({ parent: "stdin", stdin, parentPort: undefined, shutdown });
    expect(shutdown).not.toHaveBeenCalled();
    stdin.end();
    return new Promise<void>((resolve) => setImmediate(() => { expect(shutdown).toHaveBeenCalledOnce(); resolve(); }));
  });

  it("utility: ping renova o prazo, falta de ping encerra", () => {
    vi.useFakeTimers();
    const port = fakePort();
    const shutdown = vi.fn();
    linkToParent({ parent: "utility", stdin: new PassThrough(), parentPort: port, shutdown, pingTimeoutMs: 1000 });
    vi.advanceTimersByTime(900);
    port.emit({ data: { type: "ping" } });
    vi.advanceTimersByTime(900);
    expect(shutdown).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(shutdown).toHaveBeenCalledOnce();
  });

  it("utility: mensagem shutdown encerra na hora e lixo é ignorado", () => {
    const port = fakePort();
    const shutdown = vi.fn();
    linkToParent({ parent: "utility", stdin: new PassThrough(), parentPort: port, shutdown });
    port.emit("lixo");
    expect(shutdown).not.toHaveBeenCalled();
    port.emit({ data: { type: "shutdown" } });
    expect(shutdown).toHaveBeenCalledOnce();
  });

  it("none não liga nada", () => {
    const shutdown = vi.fn();
    linkToParent({ parent: "none", stdin: new PassThrough(), parentPort: undefined, shutdown }).stop();
    expect(shutdown).not.toHaveBeenCalled();
  });
});
