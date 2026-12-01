import { describe, expect, it } from "vitest";
import { mermaidSourceSchema, svgSourceSchema } from "./rich-block.schema.ts";

describe("svgSourceSchema", () => {
  it("aceita um svg completo e apara espaços", () => {
    expect(svgSourceSchema.parse('  <svg viewBox="0 0 4 4"><rect/></svg>\n')).toBe('<svg viewBox="0 0 4 4"><rect/></svg>');
  });

  it("recusa texto que não começa em <svg", () => {
    expect(svgSourceSchema.safeParse("<div></div></svg>").success).toBe(false);
    expect(svgSourceSchema.safeParse("<svgx></svgx></svg>").success).toBe(false);
  });

  it("recusa svg sem fechamento", () => {
    expect(svgSourceSchema.safeParse('<svg viewBox="0 0 4 4"><rect/>').success).toBe(false);
  });

  it("recusa svg grande demais", () => {
    expect(svgSourceSchema.safeParse(`<svg>${"a".repeat(100_000)}</svg>`).success).toBe(false);
  });
});

describe("mermaidSourceSchema", () => {
  it("aceita um diagrama e recusa vazio ou grande demais", () => {
    expect(mermaidSourceSchema.parse("graph LR; A-->B")).toBe("graph LR; A-->B");
    expect(mermaidSourceSchema.safeParse("   ").success).toBe(false);
    expect(mermaidSourceSchema.safeParse("a".repeat(20_001)).success).toBe(false);
  });
});
