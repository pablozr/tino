import type { EnginePreferenceResponse, EnginesResponse, ModelConfig } from "@tino/core";

type Engine = EnginesResponse["engines"][number];
type ClaudeModels = Extract<Engine, { id: "claude" }>["models"];
type CodexModels = Extract<Engine, { id: "codex" }>["models"];
/** Quem lê os modelos nas CLIs. Lista vazia ou erro: vale a última lista boa ou, sem ela, a reserva. */
type ModelReaders = {
  claude: () => Promise<ClaudeModels>;
  codex: () => Promise<CodexModels>;
  log: (message: string) => void;
};

const LIST_TTL_MS = 10 * 60_000;
const RETRY_MS = 30_000;

// Versão de cada apelido na CLI que vem com o SDK, a que responde quando a configuração usa um apelido.
const claudeModelAliases = new Map([
  ["haiku", "claude-haiku-5-5"],
  ["sonnet", "claude-sonnet-5-5"],
  ["opus", "claude-opus-5-5"],
  ["fable", "claude-fable-5-2"],
]);

export function claudeCatalogId(id: string): string {
  return claudeModelAliases.get(id) ?? id;
}

/** Guarda a lista por um tempo e faz consultas simultâneas dividirem a mesma leitura. */
function cachedList<T>(read: () => Promise<T[]>, fallback: T[], log: (message: string) => void) {
  let last = fallback;
  let expiresAt = 0;
  let reading: Promise<T[]> | undefined;
  return (fresh = false): Promise<T[]> => {
    if (reading) return reading;
    if (!fresh && Date.now() < expiresAt) return Promise.resolve(last);
    reading = read()
      .catch((error: unknown) => {
        log(`Lista de modelos indisponível: ${error instanceof Error ? error.message : String(error)}`);
        return [];
      })
      .then((models) => {
        if (models.length > 0) last = models;
        expiresAt = Date.now() + (models.length > 0 ? LIST_TTL_MS : RETRY_MS);
        return last;
      })
      .finally(() => { reading = undefined; });
    return reading;
  };
}

/** Modelos do seletor. Sem `readers` (orientador fictício e testes), só a lista de reserva. */
export function createEngineCatalog(models: ModelConfig, readers?: ModelReaders) {
  const efforts: ClaudeModels[number]["efforts"] = ["default", "low", "medium", "high"];
  const defaultEffort: typeof efforts = ["default"];
  const chatId = claudeCatalogId(models.chat);
  const claudeIds = new Set([models.chat, ...Object.values(models)].map(claudeCatalogId));
  const claudeFallback: ClaudeModels = [...claudeIds].map((id) => ({
    id,
    // Sem a CLI para confirmar, só ofereça esforço adicional para o modelo já conhecido.
    efforts: id === "claude-sonnet-5-5" ? efforts : defaultEffort,
  }));
  const codexFallback: CodexModels = [
    { id: "gpt-6.2-sol", efforts },
    { id: "gpt-6.2-astra", efforts },
  ];
  const readClaude = readers && cachedList(readers.claude, claudeFallback, readers.log);
  const readCodex = readers && cachedList(readers.codex, codexFallback, readers.log);

  /** O modelo configurado do chat vem primeiro: é o que responde enquanto a pessoa não escolhe outro. */
  async function claudeModels(fresh = false): Promise<ClaudeModels> {
    const listed = readClaude ? await readClaude(fresh) : claudeFallback;
    const chat = listed.find(({ id }) => id === chatId) ?? { id: chatId, efforts: defaultEffort };
    return [chat, ...listed.filter(({ id }) => id !== chatId)];
  }
  async function codexModels(fresh = false): Promise<CodexModels> {
    return readCodex ? readCodex(fresh) : codexFallback;
  }
  async function catalogPreference(choice: NonNullable<EnginePreferenceResponse["preference"]>): Promise<EnginePreferenceResponse["preference"]> {
    const catalog = choice.engineId === "claude" ? await claudeModels() : await codexModels();
    const modelId = choice.engineId === "claude" ? claudeCatalogId(choice.modelId) : choice.modelId;
    if (!catalog.some(({ id, efforts }) => id === modelId && efforts.includes(choice.effort))) return null;
    return { ...choice, modelId };
  }

  return { claudeModels, codexModels, catalogPreference };
}
