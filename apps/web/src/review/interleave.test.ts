import { describe, expect, it } from "vitest";
import { interleave } from "./interleave.ts";

describe("interleave", () => {
  it("faz rodízio na ordem dos grupos e esgota os maiores no fim", () => {
    expect(interleave([["a1", "a2", "a3"], ["b1"], ["c1", "c2"]])).toEqual(["a1", "b1", "c1", "a2", "c2", "a3"]);
  });

  it("não repete o grupo em seguida enquanto outro tiver itens", () => {
    const sizes = [1, 2, 3, 4];
    for (const a of sizes) for (const b of sizes) for (const c of sizes) {
      const out = interleave([a, b, c].map((size, group) => Array<number>(size).fill(group)));
      expect(out).toHaveLength(a + b + c);
      out.forEach((group, index) => {
        if (index > 0 && group === out[index - 1]) expect(out.slice(index).every((other) => other === group)).toBe(true);
      });
    }
  });

  it("sem grupos, devolve vazio", () => {
    expect(interleave([])).toEqual([]);
  });
});
