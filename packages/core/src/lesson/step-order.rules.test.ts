import { describe, expect, it } from "vitest";
import { sampleSteps } from "./lesson.test-data.ts";
import { stepOptionOrders } from "./step-order.rules.ts";

const sorted = (order: number[] | undefined) => [...(order ?? [])].sort();

describe("stepOptionOrders", () => {
  it("ordena cada pergunta do passo de forma estável, pelos números originais", () => {
    const steps = sampleSteps();
    const orders = stepOptionOrders(steps, "sd/03-filas");
    expect(stepOptionOrders(steps, "sd/03-filas")).toEqual(orders);
    expect(Object.keys(orders)).toEqual(steps.map((step) => step.id));
    for (const step of steps) {
      expect(sorted(orders[step.id]?.check)).toEqual([1, 2, 3]);
      expect(sorted(orders[step.id]?.second)).toEqual([1, 2, 3]);
      expect(orders[step.id]?.prediction === undefined).toBe(step.prediction === undefined);
    }
  });

  it("a certa não fica sempre no mesmo lugar, e a checagem não repete a ordem do palpite", () => {
    const steps = sampleSteps();
    const all = Array.from({ length: 30 }, (_, n) => stepOptionOrders(steps, `sd/${n}`)[steps[0]!.id]!);
    expect(new Set(all.map((orders) => orders.check.join())).size).toBeGreaterThan(3);
    expect(all.some((orders) => orders.check.join() !== orders.prediction?.join())).toBe(true);
  });

  it("mantém a ordem escrita quando um conserto cita a posição de uma opção", () => {
    const [step] = sampleSteps();
    const wrong = step!.check.options.findIndex((option) => !option.correct);
    step!.check.options[wrong]!.repair = "Compare com a segunda opção.";
    for (let n = 0; n < 10; n++) expect(stepOptionOrders([step!], `sd/${n}`)[step!.id]?.check).toEqual([1, 2, 3]);
  });
});
