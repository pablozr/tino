import { useEffect, useId, useRef } from "react";
import { flags } from "../flags.ts";
import { Button } from "../ui/Button.tsx";
import { ProviderCard } from "./ProviderCard.tsx";
import { requestCodexCheck, setCodexLogin, useCodexLogin } from "./codexLogin.ts";
import { claudeStatus, codexSoon, codexStatus, simulatedCheckMs } from "./providers.ts";
import styles from "./SettingsScreen.module.css";

/**
 * Seção Provedores das Configurações: um cartão por provedor com o estado e o login na conta.
 * Conectar é só fazer login na conta do serviço; o tino não pede nem guarda senha.
 * Flag desligada (padrão): Claude conectado e Codex "Em breve", como o antigo bloco Motores.
 * Flag ligada (card 215): o Codex traz o passo a passo e a conferência simulada; nada sai da tela.
 * O estado do login é compartilhado com a conversa (card 216), que bloqueia o envio com o Codex desconectado.
 */
/** Provedor com cartão na seção; o mesmo valor de `?provedor=` da rota das Configurações. */
type SettingsProvider = "claude" | "codex";

/**
 * Cartão que recebe o foco ao abrir a seção (card 235). Sem a flag, o Codex é só "Em breve" e não tem o que
 * conectar: ninguém chega por ele, então o foco fica com o título da tela.
 */
export function focusTarget(provider: SettingsProvider | undefined, picker: boolean): SettingsProvider | null {
  if (provider === "claude") return "claude";
  return provider === "codex" && picker ? "codex" : null;
}

/** Leva o foco ao nome do cartão pedido; os títulos têm tabIndex -1 para poder receber o foco. */
export function focusCard(
  target: SettingsProvider | null,
  headings: Record<SettingsProvider, { focus(): void } | null>,
): void {
  if (target) headings[target]?.focus();
}

export function ProvidersSection({ picker = flags.enginePicker, focus }: { picker?: boolean; focus?: SettingsProvider }) {
  const id = useId();
  const codexState = useCodexLogin();
  const checked = useRef(false);
  const codexHeading = useRef<HTMLHeadingElement>(null);
  const claudeHeading = useRef<HTMLHeadingElement>(null);
  const target = focusTarget(focus, picker);

  // Chegando pelo aviso da conversa, o foco vai para o nome do cartão do provedor, não para o título da tela.
  // Este efeito roda depois do da barra do topo (que foca o h1), então o cartão fica com o foco.
  useEffect(() => {
    focusCard(target, { claude: claudeHeading.current, codex: codexHeading.current });
  }, [target]);

  // Conferência simulada: depois de um tempo, "conectando" vira "conectado".
  useEffect(() => {
    if (codexState !== "conectando") return;
    const timer = setTimeout(() => setCodexLogin("conectado"), simulatedCheckMs);
    return () => clearTimeout(timer);
  }, [codexState]);

  // Ao conectar, o botão some: o foco volta para o nome do cartão, sem cair no começo da página.
  useEffect(() => {
    if (codexState === "conectado" && checked.current) codexHeading.current?.focus();
  }, [codexState]);

  const busy = codexState === "conectando";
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
        <ProviderCard
          id={`${id}-claude`}
          name="Claude"
          status={claudeStatus}
          tone="ok"
          logo={picker ? "claude" : undefined}
          headingRef={claudeHeading}
        />
        {picker ? (
          <ProviderCard
            id={`${id}-codex`}
            name="Codex"
            status={codexStatus[codexState]}
            tone={codexState === "conectado" ? "ok" : busy ? "wait" : "off"}
            logo="codex"
            headingRef={codexHeading}
          >
            {codexState === "conectado" ? null : (
              <>
                <ol id={`${id}-codex-steps`} className={styles.steps}>
                  <li>Instale o Codex CLI no computador.</li>
                  <li>Faça login no Codex com a sua conta do ChatGPT.</li>
                  <li>Volte aqui e confira o login.</li>
                </ol>
                {/* aria-disabled em vez de disabled: o foco fica no botão enquanto confere. */}
                <Button
                  variant="outline"
                  data-provider-login=""
                  aria-describedby={`${id}-codex-steps`}
                  aria-disabled={busy || undefined}
                  onClick={
                    busy
                      ? undefined
                      : () => {
                          checked.current = true;
                          requestCodexCheck();
                        }
                  }
                >
                  {busy ? "Conferindo…" : "Conferir login"}
                </Button>
              </>
            )}
            {/* O selo já mostra o estado; este aviso só existe para o leitor de tela ouvir a mudança. */}
            <p role="status" className="sr-only">
              {codexState === "conectado" ? "Codex conectado." : null}
              {busy ? "Conferindo o login do Codex…" : null}
            </p>
            <p className={styles.note}>Estado simulado: nada é salvo nem enviado.</p>
          </ProviderCard>
        ) : (
          <ProviderCard id={`${id}-codex`} name="Codex" status={codexSoon} tone="off" />
        )}
      </ul>
    </section>
  );
}
