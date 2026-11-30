import { describe, expect, it } from "vitest";
import { createSerialQueue } from "./serial-queue.ts";

describe("createSerialQueue", () => {
  it("roda as tarefas uma de cada vez, na ordem, e devolve o valor de cada uma", async () => {
    const serialize = createSerialQueue();
    const events: string[] = [];
    const task = (name: string, ms: number) => async () => {
      events.push(`${name}:início`);
      await new Promise((resolve) => setTimeout(resolve, ms));
      events.push(`${name}:fim`);
      return name;
    };
    const results = await Promise.all([serialize(task("a", 20)), serialize(task("b", 1))]);
    expect(results).toEqual(["a", "b"]);
    expect(events).toEqual(["a:início", "a:fim", "b:início", "b:fim"]);
  });

  it("uma tarefa que falha rejeita só a si mesma e não trava a fila", async () => {
    const serialize = createSerialQueue();
    const failing = serialize(async () => {
      throw new Error("falhou");
    });
    await expect(failing).rejects.toThrow("falhou");
    await expect(serialize(async () => "ok")).resolves.toBe("ok");
  });
});
