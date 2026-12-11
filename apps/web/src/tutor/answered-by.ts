import type { EnginesResponse, SelectorEngineId } from "@tino/core";
import { type currentWish, modelName, providerName, resolveChoice } from "./modelChoice.ts";

/**
 * Card 247: quem respondeu cada mensagem. O `done` de POST /api/chat traz `engine` e `model` (card 246); a tela
 * compara com o que estava escolhido no envio. Fica só na memória da sessão: a conversa gravada não guarda o modelo.
 */
/** A escolha efetiva no envio, como o seletor mostra. */
export function pickedNow(wish: ReturnType<typeof currentWish>, engines: EnginesResponse["engines"] | undefined) {
  const choice = resolveChoice(wish, engines);
  return { engine: choice.provider, model: choice.model?.id ?? null };
}

type Picked = ReturnType<typeof pickedNow>;

/** Quem respondeu, do fim da resposta, junto com o que estava escolhido no envio. */
export function makeAnswer(engine: SelectorEngineId | undefined, model: string | undefined, wanted: Picked) {
  return { engine, model, wanted };
}

type Answer = ReturnType<typeof makeAnswer>;

const label = (engine: SelectorEngineId | undefined, model: string | null | undefined) =>
  [engine ? providerName(engine) : null, model ? modelName(model) : null].filter(Boolean).join(" · ");

/** Texto discreto ao lado da hora e, se não foi o escolhido, um aviso curto. */
export function answerText(answer: Answer): { via: string; spoken: string; note: string | null } {
  const via = label(answer.engine, answer.model);
  const otherEngine = answer.engine !== undefined && answer.engine !== answer.wanted.engine;
  const otherModel = answer.model !== undefined && answer.wanted.model !== null && answer.model !== answer.wanted.model;
  return {
    via: `via ${via}`,
    spoken: `Respondido por ${via}`,
    note: otherEngine || otherModel ? `Você escolheu ${label(answer.wanted.engine, answer.wanted.model)}, mas respondeu ${via}.` : null,
  };
}
