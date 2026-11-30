import { describe, expect, it } from "vitest";
import { modelConfigSchema, modelNameSchema, modelRoleSchema } from "./models.schema.ts";

describe("modelNameSchema", () => {
  it("aceita apelidos e ids completos", () => {
    expect(modelNameSchema.safeParse("haiku").success).toBe(true);
    expect(modelNameSchema.safeParse("default").success).toBe(true);
    expect(modelNameSchema.safeParse("claude-opus-4-8").success).toBe(true);
  });

  it("recusa modelos de outro provedor e texto vazio", () => {
    expect(modelNameSchema.safeParse("gpt-4").success).toBe(false);
    expect(modelNameSchema.safeParse("").success).toBe(false);
  });
});

describe("modelConfigSchema", () => {
  const config = { session: "haiku", chat: "sonnet", research: "sonnet", author: "opus", grader: "sonnet", judge: "opus" };

  it("exige todos os papéis", () => {
    expect(modelConfigSchema.safeParse(config).success).toBe(true);
    const { judge: _judge, ...incomplete } = config;
    expect(modelConfigSchema.safeParse(incomplete).success).toBe(false);
  });

  it("lista os seis papéis", () => {
    expect(modelRoleSchema.options).toEqual(["session", "chat", "research", "author", "grader", "judge"]);
  });
});
