import { useSyncExternalStore } from "react";

/**
 * Card 218: escolha de provedor, modelo e esforço na caixa de mensagem, atrás da flag `enginePicker`.
 * Os provedores e o estado de instalação vêm de GET /api/engines; os modelos e os níveis de esforço são
 * uma lista simulada do front. A escolha vive só na memória da tela e ainda não chega ao agente (card 203).
 */
export const providerModels = {
  claude: [
    { id: "sonnet", name: "Sonnet" },
    { id: "opus", name: "Opus" },
    { id: "haiku", name: "Haiku" },
  ],
  codex: [{ id: "codex-default", name: "Padrão do Codex" }],
} as const;

export const efforts = [
  { id: "low", name: "Baixo" },
  { id: "medium", name: "Médio" },
  { id: "high", name: "Alto" },
] as const;

type ProviderId = keyof typeof providerModels;
type EffortId = (typeof efforts)[number]["id"];
type Choice = { provider: ProviderId; model: string; effort: EffortId };

const initial: Choice = { provider: "claude", model: "sonnet", effort: "medium" };
let current: Choice = initial;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => current;

export function useModelChoice() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function isProvider(id: string): id is ProviderId {
  return id in providerModels;
}

export function isEffort(id: string): id is EffortId {
  return efforts.some((effort) => effort.id === id);
}

/** Troca de provedor leva ao primeiro modelo dele; troca de modelo só vale para um modelo do provedor atual. */
export function choose(next: { provider?: ProviderId; model?: string; effort?: EffortId }) {
  const provider = next.provider ?? current.provider;
  const models: readonly { id: string }[] = providerModels[provider];
  const wanted = next.model ?? (provider === current.provider ? current.model : models[0]?.id);
  const model = models.some((item) => item.id === wanted) ? (wanted as string) : (models[0]?.id ?? "");
  current = { provider, model, effort: next.effort ?? current.effort };
  for (const listener of listeners) listener();
}

/** Volta à escolha inicial. Usado nos testes. */
export function resetModelChoice() {
  current = initial;
  for (const listener of listeners) listener();
}

export function modelName(provider: ProviderId, model: string) {
  const models: readonly { id: string; name: string }[] = providerModels[provider];
  return models.find((item) => item.id === model)?.name ?? model;
}

export function effortName(effort: EffortId) {
  return efforts.find((item) => item.id === effort)?.name ?? effort;
}

/** Nome do provedor para o botão, mesmo antes de o /api/engines responder. */
export function providerName(provider: ProviderId) {
  return provider === "codex" ? "Codex" : "Claude";
}
