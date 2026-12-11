import type { ReactNode } from "react";
import { Icon } from "../../ui/Icon.tsx";
import { useCopy } from "../useCopy.ts";
import styles from "./rich.module.css";

/** Bloco de código da conversa: cabeçalho com a linguagem e Copiar; o pre recebe foco para rolar pelo teclado. */
export function CodeBlock({ language, text, children }: { language: string; text: string; children: ReactNode }) {
  const { copied, copy } = useCopy(text);
  const label = language ? `Código ${language}` : "Código";
  return (
    <div className={styles.codeBlock}>
      <div className={styles.codeHead}>
        <span>{language || "código"}</span>
        <div className={styles.acts}>
          <button type="button" className={styles.act} onClick={copy} aria-label={copied ? "Código copiado" : `Copiar ${label.toLowerCase()}`}>
            <Icon name="copy" />
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
      </div>
      <span role="status" className="sr-only">
        {copied ? "Código copiado" : ""}
      </span>
      <pre className={styles.codePre} tabIndex={0} role="region" aria-label={label}>
        {children}
      </pre>
    </div>
  );
}

/** "language-ts" → "ts"; sem classe de linguagem devolve "". */
export function codeLanguage(className: string) {
  return /(?:^|[\s,])language-([^\s,]+)/.exec(className)?.[1] ?? "";
}
