import { expect, it } from "vitest";
import { createRunningWork } from "./running-work.ts";

it("recusa a segunda tarefa da mesma chave e libera a chave mesmo quando a tarefa falha", async () => {
  const work = createRunningWork<string>();
  const finish = Promise.withResolvers<void>();
  const first = work.run("a", "primeira", () => finish.promise);
  expect(await work.run("a", "segunda", async () => {})).toBe(false);
  expect(await work.run("b", "outra", async () => {})).toBe(true);
  expect(work.get("a")).toBe("primeira");
  finish.reject(new Error("falhou"));
  await expect(first).rejects.toThrow("falhou");
  expect(work.get("a")).toBeNull();
  expect(await work.run("a", "terceira", async () => {})).toBe(true);
});

it("parar aborta, espera a tarefa gravar e quem chega nesse meio tempo roda depois dela", async () => {
  const work = createRunningWork<string>();
  const order: string[] = [];
  const save = Promise.withResolvers<void>();
  const first = work.run("a", "primeira", async (signal) => {
    await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
    await save.promise;
    order.push("gravou");
  });
  const stopped = work.stop("a").then(() => order.push("parou"));
  expect(work.get("a")).toBeNull();
  const next = work.run("a", "segunda", async () => void order.push("segunda"));
  save.resolve();
  await Promise.all([first, stopped, next]);
  expect(order[0]).toBe("gravou");
  expect(order.toSorted()).toEqual(["gravou", "parou", "segunda"]);
});

it("parar sem nada rodando é inofensivo, e stopAll interrompe todas as chaves", async () => {
  const work = createRunningWork<string>();
  await work.stop("a");
  const untilAborted = (signal: AbortSignal) => new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
  const runs = [work.run("a", "1", untilAborted), work.run("b", "2", untilAborted)];
  await work.stopAll();
  expect(await Promise.all(runs)).toEqual([true, true]);
  expect(work.list()).toEqual([]);
});
