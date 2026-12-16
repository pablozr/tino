import type { SelectorEngineId } from "@tino/core";
import { type ReactNode, type RefObject, useEffect, useId, useRef, useState } from "react";
import { flags } from "../flags.ts";
import { useMessages } from "../language/language.ts";
import { useCopy } from "../tutor/useCopy.ts";
import { Button } from "../ui/Button.tsx";
import { settingsMessages } from "./messages.ts";
import { ProviderCard } from "./ProviderCard.tsx";
import { useProviderLogin } from "./providerLogin.ts";
import { loginState } from "./providers.ts";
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
 * Conectar é só fazer login na conta do serviço; o Tino não pede nem guarda senha.
 * O Claude mostra o login informado pelo servidor. Com a flag ligada, o Codex também mostra seu estado e como conectar.
 */
export function ProvidersSection({ picker = flags.enginePicker, focus }: { picker?: boolean; focus?: SelectorEngineId }) {
  const text = useMessages(settingsMessages).providers;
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
        {text.title}
      </h2>
      <p className={styles.lead}>{text.lead}</p>
      <ul className={styles.cards}>
        <LoginCard id={`${id}-claude`} {...claude} heading={claudeHeading} showLogo={picker} />
        {picker ? (
          <LoginCard id={`${id}-codex`} {...codex} heading={codexHeading} showLogo />
        ) : (
          <ProviderCard id={`${id}-codex`} name="Codex" status={text.soon} tone="off" />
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

type Provider = { provider: SelectorEngineId; name: "Claude" | "Codex" };

const claude: Provider = {
  provider: "claude",
  name: "Claude",
};

const codex: Provider = {
  provider: "codex",
  name: "Codex",
};

/**
 * Comando de login de cada provedor. O do Codex vem do servidor (card 382), porque entra no perfil do piloto:
 * sem ele, a tela não inventa um `codex login`, que entraria em outro perfil.
 */
function loginCommand(engines: ReturnType<typeof useProviderLogin>["engines"], provider: SelectorEngineId): string | undefined {
  if (provider === "claude") return "claude auth login";
  return engines?.find((engine) => engine.id === "codex")?.loginCommand;
}

/**
 * Passo a passo de cada estado (card 248): sem a CLI, começa por instalar; com a CLI, vai direto ao comando de
 * login do provedor, sem mandar instalar de novo.
 */
function loginSteps(
  text: (typeof settingsMessages)["pt"]["providers"],
  provider: SelectorEngineId,
  command: string,
  state: ReturnType<typeof loginState>,
): ReactNode[] {
  const login = (
    <>
      {text.run} <code>{command}</code> {text.signIn[provider]}
    </>
  );
  const steps = [text.openTerminal[provider], login, text.comeBack];
  return state === "naoInstalado" ? [text.install[provider], ...steps] : steps;
}

function LoginCard({
  id,
  provider,
  name,
  heading,
  showLogo,
}: Provider & { id: string; heading: RefObject<HTMLHeadingElement | null>; showLogo: boolean }) {
  const text = useMessages(settingsMessages).providers;
  const login = useProviderLogin(provider, true);
  const command = loginCommand(login.engines, provider);
  const { copied, failed, copy } = useCopy(command ?? "");
  const [checkState, setCheckState] = useState<"pending" | "failed" | null>(null);
  const [said, setSaid] = useState("");
  const asking = checkState === "pending";
  const state = asking ? "conferindo" : checkState === "failed" ? "desconhecido" : login.state;
  const showCheck = state !== "conectado" && !(state === "conferindo" && !login.engines);

  async function check() {
    setCheckState("pending");
    setSaid(text.checkResult.conferindo(name));
    const result = await login.check();
    const next = result.data ? loginState(result.data.engines, provider) : "desconhecido";
    setCheckState(result.data ? null : "failed");
    setSaid(text.checkResult[next](name));
    // Ao conectar, o botão some: o foco volta para o nome do cartão, sem cair no começo da página.
    if (next === "conectado") heading.current?.focus();
  }

  return (
    <ProviderCard id={id} name={name} status={state === "conectado" ? text.connected[provider] : text.status[state]} tone={tones[state]} logo={showLogo ? provider : undefined} headingRef={heading}>
      {showCheck ? (
        <>
          {command ? (
            <ol id={`${id}-steps`} className={styles.steps}>
              {loginSteps(text, provider, command, state).map((step, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: lista fixa, sempre na mesma ordem.
                <li key={index}>{step}</li>
              ))}
            </ol>
          ) : null}
          {state === "desconhecido" ? (
            <p className={styles.note}>{text.unknownNote}</p>
          ) : null}
          <div className={styles.actions}>
            {command ? (
              <Button variant="outline" data-copy-command="" aria-describedby={`${id}-steps`} onClick={copy}>
                {copied ? text.commandCopied : text.copyCommand}
              </Button>
            ) : null}
            {/* aria-disabled em vez de disabled: o foco fica no botão enquanto confere. */}
            <Button
              variant="outline"
              data-provider-login=""
              aria-describedby={command ? `${id}-steps` : undefined}
              aria-disabled={asking || undefined}
              onClick={asking ? undefined : () => void check()}
            >
              {asking ? text.checking : text.check}
            </Button>
          </div>
          <span role="status" className={failed ? styles.note : "sr-only"}>
            {copied ? text.commandCopied : failed ? text.copyFailed : ""}
          </span>
        </>
      ) : null}
      {/* O selo já mostra o estado; este aviso só existe para o leitor de tela ouvir o resultado da conferência. */}
      <p role="status" className="sr-only">
        {said}
      </p>
    </ProviderCard>
  );
}
