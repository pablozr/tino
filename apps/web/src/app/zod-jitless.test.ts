import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import mainSource from "../main.tsx?raw";

afterEach(() => vi.unstubAllGlobals());

it("não avalia código em tempo de execução, que a política do app desktop bloqueia e registra no console", async () => {
  await import("./zod-jitless.ts");
  const evaluate = vi.fn();
  vi.stubGlobal("Function", evaluate);

  expect(z.object({ a: z.string() }).parse({ a: "x" })).toEqual({ a: "x" });
  expect(evaluate).not.toHaveBeenCalled();
});

it("é o primeiro import da entrada: os schemas decidem isso quando são criados", () => {
  expect(mainSource.match(/^import .*$/m)?.[0]).toBe('import "./app/zod-jitless.ts";');
});
