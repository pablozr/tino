import { routeHref } from "../app/routes.ts";
import { useMessages } from "../language/language.ts";
import { settingsMessages } from "./messages.ts";
import { useProviderLogin } from "./providerLogin.ts";
import styles from "./ProviderNotice.module.css";

/**
 * Aviso para as telas que dependem do orientador (card 395): com o Claude Code ausente ou sem login, diz o que
 * falta e leva ao cartão do Claude em Configurações, onde estão o passo a passo e o botão Conferir login.
 * A Conversa e o Estudo já avisam na própria caixa de mensagem; Configurações mostra o cartão do provedor.
 */
export function ProviderNotice() {
  const text = useMessages(settingsMessages).providers.notice;
  const { state } = useProviderLogin("claude", true);
  if (state !== "naoInstalado" && state !== "desconectado") return null;
  return (
    <p className={styles.notice} role="status">
      {state === "naoInstalado" ? text.install : text.connect}{" "}
      <a href={routeHref({ screen: "settings", provider: "claude" })}>{text.action}</a>
    </p>
  );
}
