import { describe, expect, it } from "vitest";
import { onUnlessZero } from "./flags.ts";

describe("flags (card 250)", () => {
  it("liga o seletor sem configurar nada", () => {
    expect(onUnlessZero(undefined)).toBe(true);
    expect(onUnlessZero("")).toBe(true);
    expect(onUnlessZero("1")).toBe(true);
  });

  it("desliga com a variável igual a 0", () => {
    expect(onUnlessZero("0")).toBe(false);
  });
});
