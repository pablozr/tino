import type { SelectorEngineId } from "@tino/core";
import { type ReactNode, type RefObject, useEffect, useId, useRef, useState } from "react";
import { flags } from "../flags.ts";
import { Button } from "../ui/Button.tsx";
import { ProviderCard } from "./ProviderCard.tsx";
import { useProviderLogin } from "./providerLogin.ts";
import { checkResult, claudeStatus, codexSoon, loginState, loginStatusText } from "./providers.ts";
import styles from "./SettingsScreen.module.css";

/**
 * Cartão que recebe o foco ao abrir a seção (card 235). Sem a flag, o Codex é só "Em breve" e não tem o que
 * conectar: ninguém chega por ele, então o foco fica com o título da tela.
 */
export function focusTarget(provider: SelectorEngineId | undefined, picker: boolean): SelectorEngineId | null {
  if (provider === "claude") return "claude";
  return provider === "codex" && picker ? "codex" : null;
}

/** Leva o foco ao nome do cartão pedido; os títulos têm tabIndex -1 para poder receber o foco. */
export function focusCard(
  target: SelectorEngineId | null,
  headings: Record<SelectorEngineId, { focus(): void } | null>,
): void {
  if (target) headings[target]?.focus();
}

/**
 * Seção Provedores das Configurações: um cartão por provedor com o estado e o login na conta.
 * Conectar é só fazer login na conta do serviço; o tino não pede nem guarda senha.
 * Flag desligada (padrão): Claude conectado e Codex "Em breve", como o antigo bloco Motores.
 * Flag ligada: os dois cartões mostram o login como o servidor informa (cards 223 e 227) e o passo a passo.
 */
export function ProvidersSection({ picker = flags.enginePicker, focus }: { picker?: boolean; focus?: SelectorEngineId }) {
  const id = useId();
  const codexHeading = useRef<HTMLHeadingElement>(null);
  const claudeHeading = useRef<HTMLHeadingElement>(null);
  const target = focusTarget(focus, picker);

  // Chegando pelo aviso da conversa, o foco vai para o nome do cartão do provedor, não para o título da tela.
  // Este efeito roda depois do da barra do topo (que foca o h1), então o cartão fica com o foco.
  useEffect(() => {
    focusCard(target, { claude: claudeHeading.current, codex: codexHeading.current });
  }, [target]);

  return (
    <section className={styles.section} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={styles.sectionTitle}>
        Provedores
      </h2>
      <p className={styles.lead}>
        O provedor é o serviço de IA que responde no tino. Conectar é só fazer login na sua conta: o tino não pede nem
        guarda senha.
      </p>
      <ul className={styles.cards}>
        {picker ? (
          <>
            <LoginCard id={`${id}-claude`} {...claude} heading={claudeHeading} />
            <LoginCard id={`${id}-codex`} {...codex} heading={codexHeading} />
          </>
        ) : (
          <>
            <ProviderCard id={`${id}-claude`} name="Claude" status={claudeStatus} tone="ok" headingRef={claudeHeading} />
            <ProviderCard id={`${id}-codex`} name="Codex" status={codexSoon} tone="off" />
          </>
        )}
      </ul>
    </section>
  );
}

const tones = {
  conferindo: "wait",
  naoInstalado: "off",
  desconectado: "off",
  desconhecido: "unknown",
  conectado: "ok",
} as const;

type Provider = { provider: SelectorEngineId; name: "Claude" | "Codex"; install: string; command: string; account: string };

const claude: Provider = {
  provider: "claude",
  name: "Claude",
  install: "Instale o Claude Code no computador.",
  command: "claude auth login",
  account: "a conta da sua assinatura do Claude",
};

const codex: Provider = {
  provider: "codex",
  name: "Codex",
  install: "Instale o Codex CLI no computador.",
  command: "codex login",
  account: "a sua conta do ChatGPT",
};

/**
 * Passo a passo de cada estado (card 248): sem a CLI, começa por instalar; com a CLI, vai direto ao comando de
 * login do provedor, sem mandar instalar de novo.
 */
function loginSteps({ install, command, account }: Provider, state: ReturnType<typeof loginState>): ReactNode[] {
  const login = (
    <>
      Execute <code>{command}</code> e entre com {account}.
    </>
  );
  const steps = ["Abra o Terminal.", login, "Volte aqui e confira o login."];
  return state === "naoInstalado" ? [install, ...steps] : steps;
}

function LoginCard({
  id,
  provider,
  name,
  heading,
  ...rest
}: Provider & { id: string; heading: RefObject<HTMLHeadingElement | null> }) {
  const login = useProviderLogin(provider, true);
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState("");
  const state = asking ? "conferindo" : login.state;
  const showSteps = state !== "conectado" && !(state === "conferindo" && !login.engines);

  async function check() {
    setAsking(true);
    setSaid(checkResult(name, "conferindo"));
    const result = await login.check();
    const next = result.data ? loginState(result.data.engines, provider) : "desconhecido";
    setAsking(false);
    setSaid(checkResult(name, next));
    // Ao conectar, o botão some: o foco volta para o nome do cartão, sem cair no começo da página.
    if (next === "conectado") heading.current?.focus();
  }

  return (
    <ProviderCard id={id} name={name} status={loginStatusText[provider][state]} tone={tones[state]} logo={provider} headingRef={heading}>
      {showSteps ? (
        <>
          <ol id={`${id}-steps`} className={styles.steps}>
            {loginSteps({ provider, name, ...rest }, state).map((step, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: lista fixa, sempre na mesma ordem.
              <li key={index}>{step}</li>
            ))}
          </ol>
          {state === "desconhecido" ? (
            <p className={styles.note}>
              {`Não deu para confirmar o login agora. Você ainda pode enviar com o ${name}; se a resposta falhar, confira de novo.`}
            </p>
          ) : null}
          {/* aria-disabled em vez de disabled: o foco fica no botão enquanto confere. */}
          <Button
            variant="outline"
            data-provider-login=""
            aria-describedby={`${id}-steps`}
            aria-disabled={asking || undefined}
            onClick={asking ? undefined : () => void check()}
          >
            {asking ? "Conferindo…" : "Conferir login"}
          </Button>
        </>
      ) : null}
      {/* O selo já mostra o estado; este aviso só existe para o leitor de tela ouvir o resultado da conferência. */}
      <p role="status" className="sr-only">
        {said}
      </p>
    </ProviderCard>
  );
}
