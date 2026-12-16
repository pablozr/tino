import type { ReactNode } from "react";
import { useMessages } from "../../language/language.ts";
import { Icon } from "../../ui/Icon.tsx";
import { tutorMessages } from "../messages.ts";
import { useCopy } from "../useCopy.ts";
import styles from "./rich.module.css";

/** Bloco de código da conversa: cabeçalho com a linguagem e Copiar; o pre recebe foco para rolar pelo teclado. */
export function CodeBlock({ language, text, children }: { language: string; text: string; children: ReactNode }) {
  const { copied, failed, copy } = useCopy(text);
  const t = useMessages(tutorMessages);
  return (
    <div className={styles.codeBlock}>
      <div className={styles.codeHead}>
        <span>{language || t.rich.codeHead}</span>
        <div className={styles.acts}>
          <button type="button" className={styles.act} onClick={copy} aria-label={copied ? t.rich.codeCopied : t.rich.copyCode(language)}>
            <Icon name="copy" />
            {copied ? t.copied : t.copy}
          </button>
        </div>
      </div>
      <span role="status" className={failed ? styles.copyWarning : "sr-only"}>
        {copied ? t.rich.codeCopied : failed ? t.copyFailed : ""}
      </span>
      <pre className={styles.codePre} tabIndex={0} role="region" aria-label={t.rich.code(language)}>
        {children}
      </pre>
    </div>
  );
}

/** "language-ts" → "ts"; sem classe de linguagem devolve "". */
export function codeLanguage(className: string) {
  return /(?:^|[\s,])language-([^\s,]+)/.exec(className)?.[1] ?? "";
}
