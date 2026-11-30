import { describe, expect, it } from "vitest";
import { searchQuerySchema } from "./index.schema.ts";

describe("searchQuerySchema", () => {
  it("apara o texto e aplica o limite padrão", () => {
    expect(searchQuerySchema.parse({ text: "  idempotência " })).toEqual({ text: "idempotência", limit: 8 });
  });

  it("recusa texto vazio, limite fora da faixa e curso inválido", () => {
    expect(searchQuerySchema.safeParse({ text: "   " }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ text: "filas", limit: 21 }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ text: "filas", courseId: "Curso X" }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ text: "filas", kinds: [] }).success).toBe(false);
  });
});
