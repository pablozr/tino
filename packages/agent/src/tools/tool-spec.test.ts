import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createTestContext } from "../testing/tool-test-data.ts";
import { defineTool } from "./tool-spec.ts";
import { toolOk, zodIssues } from "./tool-result.ts";

const echo = defineTool({
  name: "echo",
  description: "ecoa",
  shape: { items: z.array(z.object({ n: z.number() })), text: z.string().min(2) },
  readOnly: true,
  run: async (input) => toolOk(input.text),
});

describe("defineTool", () => {
  it("devolve erros do zod com caminho e ação, lidos pelo modelo", async () => {
    const { ctx, calls } = createTestContext();
    const out = await echo.call({ items: [{ n: "x" }], text: "a" }, ctx);
    expect(out).toMatchObject({ ok: false, code: "invalid_input" });
    expect(out.text).toContain("ERROR invalid_input\nCorrija os campos");
    expect(out.text).toContain("- items[0].n:");
    expect(out.text).toContain("- text:");
    expect(calls).toEqual([expect.objectContaining({ name: "echo", ok: false, errorCode: "invalid_input" })]);
  });

  it("roda com entrada válida e registra a chamada", async () => {
    const { ctx, calls } = createTestContext();
    expect(await echo.call({ items: [], text: "oi" }, ctx)).toEqual({ ok: true, text: "oi" });
    expect(calls[0]).toMatchObject({ ok: true, errorCode: null });
  });

  it("aplica o limite por mensagem", async () => {
    const { ctx } = createTestContext();
    ctx.limits.chat.perMessage.echo = 1;
    await echo.call({ items: [], text: "oi" }, ctx);
    const second = await echo.call({ items: [], text: "oi" }, ctx);
    expect(second).toMatchObject({ ok: false, code: "limit_exceeded" });
  });

  it("converte exceção em erro internal sem lançar", async () => {
    const boom = defineTool({
      name: "boom",
      description: "x",
      shape: {},
      readOnly: true,
      run: async () => {
        throw new Error("falhou");
      },
    });
    const { ctx } = createTestContext();
    expect(await boom.call({}, ctx)).toMatchObject({ ok: false, code: "internal" });
  });
});

describe("zodIssues", () => {
  it("renderiza índices entre colchetes", () => {
    const parsed = z.object({ a: z.object({ b: z.array(z.string()) }) }).safeParse({ a: { b: [1] } });
    expect(parsed.success ? [] : zodIssues(parsed.error)).toEqual([{ path: "a.b[0]", message: expect.any(String) }]);
  });
});
