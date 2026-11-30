import { describe, expect, it } from "vitest";
import { z } from "zod";
import { issuesFromZod } from "./zod.rules.ts";

describe("issuesFromZod", () => {
  it("renderiza índices entre colchetes", () => {
    const parsed = z.object({ a: z.object({ b: z.array(z.string()) }) }).safeParse({ a: { b: [1] } });
    expect(parsed.success ? [] : issuesFromZod(parsed.error)).toEqual([{ path: "a.b[0]", message: expect.any(String) }]);
  });
});
