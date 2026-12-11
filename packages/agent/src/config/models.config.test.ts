import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS, modelOption, resolveModels } from "./models.config.ts";

describe("resolveModels", () => {
  it("usa os padrões sem env nem overrides", () => {
    expect(resolveModels({ env: {} })).toEqual({ ok: true, value: DEFAULT_MODELS });
  });

  it("aplica env e depois overrides, nessa prioridade", () => {
    const result = resolveModels({
      env: { TINO_MODEL_CHAT: "opus", TINO_MODEL_SESSION: "sonnet", TINO_MODEL_JUDGE: "" },
      overrides: { chat: "claude-sonnet-5" },
    });
    expect(result).toEqual({ ok: true, value: { ...DEFAULT_MODELS, session: "sonnet", chat: "claude-sonnet-5" } });
  });

  it("resolve o modelo opcional do mapa parcial sem mudar o autor", () => {
    const env = { TINO_MODEL_AUTHOR_MAP_PARTIAL: "haiku" };
    expect(resolveModels({ env })).toEqual({ ok: true, value: { ...DEFAULT_MODELS, authorMapPartial: "haiku" } });
    expect(resolveModels({ env, overrides: { authorMapPartial: "sonnet" } })).toEqual({ ok: true, value: { ...DEFAULT_MODELS, authorMapPartial: "sonnet" } });
    expect(resolveModels({ env: { TINO_MODEL_AUTHOR_MAP_PARTIAL: "gpt-5" } })).toMatchObject({ ok: false, error: { path: "authorMapPartial" } });
  });

  it("recusa um nome que não é apelido nem id claude-*", () => {
    const result = resolveModels({ env: { TINO_MODEL_AUTHOR: "gpt-5" } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.path).toBe("author");
  });
});

describe("modelOption", () => {
  it("omite model quando o nome é default", () => {
    expect(modelOption("default")).toEqual({});
    expect(modelOption("opus")).toEqual({ model: "opus" });
  });
});
