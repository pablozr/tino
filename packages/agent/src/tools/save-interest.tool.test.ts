import { describe, expect, it } from "vitest";
import { createTestContext } from "../testing/tool-test-data.ts";
import { saveInterestTool } from "./save-interest.tool.ts";

describe("save_interest", () => {
  it("guarda uma nota, grava o arquivo e emite a ação", async () => {
    const { ctx, writes, events } = createTestContext();
    const out = await saveInterestTool.call({ text: "monads em typescript" }, ctx);
    expect(out).toMatchObject({ ok: true, text: "Guardado 2026-11-30-monads-em-typescript: monads em typescript" });
    expect(writes).toEqual(["entrada/2026-11-30-monads-em-typescript.json"]);
    expect(events).toEqual([{ type: "action", action: { verb: "saved", target: "saved", label: "monads em typescript", detail: "sem assunto" } }]);
  });

  it("fala de Rumo, a tela que existe, e não do antigo quadro", () => {
    expect(saveInterestTool.description).toContain("Rumo");
    expect(saveInterestTool.description).not.toMatch(/quadro/i);
  });

  it("usa o título da página num link", async () => {
    const { ctx } = createTestContext();
    ctx.fetchTitle = async () => "Ownership em Rust";
    await saveInterestTool.call({ text: "https://example.com/a" }, ctx);
    expect(await ctx.vault.listSaved()).toMatchObject([{ kind: "link", url: "https://example.com/a", title: "Ownership em Rust" }]);
  });

  it("sem título da página, usa host e caminho", async () => {
    const { ctx } = createTestContext();
    await saveInterestTool.call({ text: "https://www.youtube.com/watch?v=x" }, ctx);
    expect(await ctx.vault.listSaved()).toMatchObject([{ title: "youtube.com/watch" }]);
  });
});
