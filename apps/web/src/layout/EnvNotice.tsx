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
        ? "Havia uma chave da API no ambiente; o orientador a ignora e usa a assinatura."
        : `O orientador não está usando a assinatura (origem da credencial: ${source}).`}
    </p>
  );
}
