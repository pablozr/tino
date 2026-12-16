import { useMessages } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import styles from "./MessageList.module.css";
import { tutorMessages } from "./messages.ts";
import { loginCommand } from "./turn-announcement.ts";
import { useCopy } from "./useCopy.ts";

/** Passos de login do Claude Code, com o comando à mão para copiar; usado no chat e na correção pendente (card 395). */
export function LoginSteps() {
  const t = useMessages(tutorMessages).login;
  const { copied, copy } = useCopy(loginCommand);
  return (
    <div className={styles.login}>
      <p>{t.intro}</p>
      <Markdown>{t.steps}</Markdown>
      <div>
        <button type="button" className={styles.metaButton} onClick={copy}>
          <Icon name="copy" />
          {copied ? t.commandCopied : t.copyCommand}
        </button>
      </div>
    </div>
  );
}
