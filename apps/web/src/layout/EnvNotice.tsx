import type { TutorStatus } from "@tino/core";
import styles from "./EnvNotice.module.css";

export function EnvNotice({ tutor }: { tutor: TutorStatus }) {
  const ignored = tutor.apiKeyWasSet || tutor.authTokenWasSet;
  const source = tutor.lastApiKeySource;
  const unexpectedSource = source !== null && source !== "none" && source !== "oauth";
  if (!ignored && !unexpectedSource) return null;
  return (
    <p className={styles.notice} role="status">
      {ignored
        ? "Uma chave da API estava definida no ambiente. O Tino a ignora e usa a sua assinatura."
        : `O orientador não está usando a sua assinatura. O acesso veio de: ${source}.`}
    </p>
  );
}
