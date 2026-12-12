import type { EnginePreferenceResponse, EnginesResponse } from "@tino/core";
import { useSyncExternalStore } from "react";

/**
 * Card 218: escolha de provedor, modelo e esforço na caixa de mensagem, atrás da flag `enginePicker`.
 * Provedores, modelos e níveis de esforço vêm do catálogo local em GET /api/engines (cards 217 e 219).
 * Card 228: a escolha é lembrada pela preferência local do servidor (GET/POST /api/engines/preference, card 220).
 * Ela ainda não chega ao agente (card 203).
 *
 * O que fica guardado é o pedido da pessoa; `resolveChoice` cruza o pedido com o catálogo, para um modelo
 * ou esforço que sumiu do catálogo cair no primeiro disponível, em vez de mostrar uma escolha inválida.
 */
type Engine = EnginesResponse["engines"][number];
type ProviderId = Engine["id"];
type Effort = Engine["models"][number]["efforts"][number];
type Wish = { provider: ProviderId; model: string | null; effort: Effort | null };

const initial: Wish = { provider: "claude", model: null, effort: null };
let current: Wish = initial;
// Depois de a pessoa escolher nesta sessão, a preferência salva que chegar atrasada não passa por cima.
let touched = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => current;

export function useModelChoice() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

function notify() {
  for (const listener of listeners) listener();
}

/** Trocar de provedor volta ao primeiro modelo dele; o esforço pedido continua valendo se o modelo novo tiver. */
export function choose(next: { provider?: ProviderId; model?: string; effort?: Effort }) {
  const provider = next.provider ?? current.provider;
  const model = next.model ?? (provider === current.provider ? current.model : null);
  current = { provider, model, effort: next.effort ?? current.effort };
  touched = true;
  notify();
}

/** O pedido atual, para guardar o que estava escolhido no envio (card 247). */
export function currentWish(): Wish {
  return current;
}

/** Escolha feita nesta sessão, que deve ser gravada. Antes da primeira escolha, nada a gravar. */
export function chosenInSession() {
  return touched;
}

/** Usa a preferência salva no servidor, a menos que a pessoa já tenha escolhido nesta sessão. */
export function adoptSaved(saved: EnginePreferenceResponse["preference"]) {
  if (touched || !saved) return;
  if (current.provider === saved.engineId && current.model === saved.modelId && current.effort === saved.effort) return;
  current = { provider: saved.engineId, model: saved.modelId, effort: saved.effort };
  notify();
}

/** Volta à escolha inicial. Usado nos testes. */
export function resetModelChoice() {
  current = initial;
  touched = false;
  notify();
}

const effortNames: Record<Effort, string> = { default: "Padrão", low: "Baixo", medium: "Médio", high: "Alto" };

export function effortName(effort: Effort) {
  return effortNames[effort];
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Nome curto do modelo a partir do id do catálogo: "claude-sonnet-5-5" vira "Sonnet 5.5", "gpt-6.2-sol" vira "GPT-6.2 Sol". */
export function modelName(id: string) {
  const claude = /^claude-([a-z]+)-(\d+)-(\d+)$/.exec(id);
  if (claude) return `${capital(claude[1] ?? "")} ${claude[2]}.${claude[3]}`;
  const gpt = /^gpt-([\d.]+)-([a-z]+)$/.exec(id);
  if (gpt) return `GPT-${gpt[1]} ${capital(gpt[2] ?? "")}`;
  if (id === "default") return "Padrão do Claude";
  if (/^[a-z]+$/.test(id)) return capital(id);
  return id;
}

/** Nome do provedor para o botão, mesmo antes de o /api/engines responder. */
export function providerName(provider: ProviderId) {
  return provider === "codex" ? "Codex" : "Claude";
}

type ResolvedChoice = {
  provider: ProviderId;
  models: { id: string; name: string }[];
  model: { id: string; name: string } | null;
  efforts: Effort[];
  effort: Effort | null;
};

/**
 * Provedor escolhível: o Claude sempre (é o padrão, card 248); o Codex instalado e com o piloto ativo (card 250).
 * Enquanto o piloto não existir na main, o servidor manda `pilot: false` e o Codex fica fora.
 */
export function selectable(engine: { id: ProviderId; status: string; pilot?: boolean }): boolean {
  if (engine.id === "claude") return true;
  return engine.status !== "not_installed" && engine.pilot === true;
}

/**
 * Escolha efetiva diante do catálogo. Sem catálogo ainda, só o provedor. Provedor fora do catálogo ou não
 * instalado volta ao Claude, que está sempre disponível.
 */
export function resolveChoice(wish: Wish, engines: readonly Engine[] | undefined): ResolvedChoice {
  if (!engines) return { provider: wish.provider, models: [], model: null, efforts: [], effort: null };
  const wanted = engines.find((engine) => engine.id === wish.provider);
  const engine = wanted && selectable(wanted) ? wanted : engines.find((item) => item.id === "claude");
  if (!engine) return { provider: "claude", models: [], model: null, efforts: [], effort: null };
  const picked = engine.models.find((model) => model.id === wish.model) ?? engine.models[0];
  const efforts: Effort[] = picked ? [...picked.efforts] : [];
  const effort = wish.effort && efforts.includes(wish.effort) ? wish.effort : (efforts[0] ?? null);
  return {
    provider: engine.id,
    models: engine.models.map((model) => ({ id: model.id, name: modelName(model.id) })),
    model: picked ? { id: picked.id, name: modelName(picked.id) } : null,
    efforts,
    effort,
  };
}
