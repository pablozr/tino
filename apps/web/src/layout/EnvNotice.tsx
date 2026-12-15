import type { TutorStatus } from "@tino/core";
import { useMessages } from "../language/language.ts";
import styles from "./EnvNotice.module.css";
import { layoutMessages } from "./messages.ts";

export function EnvNotice({ tutor }: { tutor: TutorStatus }) {
  const text = useMessages(layoutMessages).env;
  const ignored = tutor.apiKeyWasSet || tutor.authTokenWasSet;
  const source = tutor.lastApiKeySource;
  const unexpectedSource = source !== null && source !== "none" && source !== "oauth";
  if (!ignored && !unexpectedSource) return null;
  return (
    <p className={styles.notice} role="status">
      {ignored ? text.keyIgnored : text.otherSource(`${source}`)}
    </p>
  );
}
