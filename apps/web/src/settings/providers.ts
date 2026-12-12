import type { EnginesResponse } from "@tino/core";

/**
 * Provedores de IA conhecidos (ADR 0027) e o estado do login em cada um.
 * O estado vem de GET /api/engines: instalação e `loginStatus` do Codex (card 223) e do Claude (card 227).
 */

type Engine = EnginesResponse["engines"][number];
type ProviderId = Engine["id"];

/** Textos curtos de cada estado, com o modo de conectar de cada provedor. */
const common = {
  conferindo: "Conferindo o login…",
  naoInstalado: "Não instalado",
  desconectado: "Não conectado",
  desconhecido: "Login não confirmado",
} as const;

export const codexSoon = "Em breve";

export const loginStatusText = {
  claude: { ...common, conectado: "Conectado, pela sua assinatura" },
  codex: { ...common, conectado: "Conectado, pela sua assinatura do ChatGPT" },
} as const;

type LoginState = keyof typeof common | "conectado";

/**
 * Estado do login de um provedor a partir do catálogo. Sem catálogo ainda, "conferindo". O servidor só confirma
 * conectado ou desconectado quando a própria CLI confirma; o resto vem como `unknown`, que aqui vira
 * "desconhecido": um estado neutro, que não bloqueia o envio.
 */
export function loginState(engines: readonly Engine[] | undefined, provider: ProviderId): LoginState {
  if (!engines) return "conferindo";
  const engine = engines.find((item) => item.id === provider);
  if (!engine) return "desconhecido";
  if (engine.status === "not_installed") return "naoInstalado";
  if (engine.loginStatus === "logged_in") return "conectado";
  return engine.loginStatus === "not_logged_in" ? "desconectado" : "desconhecido";
}

/** O que o leitor de tela ouve depois de conferir o login. */
export function checkResult(name: "Claude" | "Codex", state: LoginState): string {
  return {
    conferindo: `Conferindo o login do ${name}…`,
    naoInstalado: `O ${name} não está instalado neste computador.`,
    desconectado: `O ${name} ainda não está conectado.`,
    desconhecido: `Não deu para confirmar o login do ${name}.`,
    conectado: `${name} conectado.`,
  }[state];
}
