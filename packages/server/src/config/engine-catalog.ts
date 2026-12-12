import type { EnginePreferenceResponse, EnginesResponse, ModelConfig } from "@tino/core";

// IDs fixos para o seletor da assinatura Claude. A configuração dos papéis conserva seus aliases.
const claudeModelAliases = new Map([
  ["haiku", "claude-haiku-5-5"],
  ["sonnet", "claude-sonnet-5-5"],
  ["opus", "claude-opus-5-5"],
  ["fable", "claude-fable-5-2"],
]);

export function claudeCatalogId(id: string): string {
  return claudeModelAliases.get(id) ?? id;
}

export function createEngineCatalog(models: ModelConfig) {
  // A rota oferece um subconjunto estável de níveis para o seletor.
  const efforts: EnginesResponse["engines"][number]["models"][number]["efforts"] = ["default", "low", "medium", "high"];
  const defaultEffort: typeof efforts = ["default"];
  const claudeIds = new Set([models.chat, ...Object.values(models)].map(claudeCatalogId));
  const claudeModels = [...claudeIds].map((id) => ({
    id,
    // Só ofereça esforço adicional para o modelo já suportado pelo seletor.
    efforts: id === "claude-sonnet-5-5" ? efforts : defaultEffort,
  }));
  const codexModels = [
    { id: "gpt-6.2-sol", efforts },
    { id: "gpt-6.2-astra", efforts },
  ];
  function catalogPreference(choice: NonNullable<EnginePreferenceResponse["preference"]>): EnginePreferenceResponse["preference"] {
    const catalog = choice.engineId === "claude" ? claudeModels : codexModels;
    const modelId = choice.engineId === "claude" ? claudeCatalogId(choice.modelId) : choice.modelId;
    if (!catalog.some(({ id, efforts }) => id === modelId && efforts.includes(choice.effort))) return null;
    return { ...choice, modelId };
  }

  return { claudeModels, codexModels, catalogPreference };
}
