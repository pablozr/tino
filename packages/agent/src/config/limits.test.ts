import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS, toolServerTimeoutMs } from "./limits.ts";

describe("toolServerTimeoutMs", () => {
  it("cobre a pesquisa inteira com o reparo e cabe no turno do chat", () => {
    expect(toolServerTimeoutMs(DEFAULT_LIMITS)).toBe(1_310_000);
    expect(toolServerTimeoutMs(DEFAULT_LIMITS)).toBeLessThan(DEFAULT_LIMITS.chat.turnTimeoutMs);
  });
});
