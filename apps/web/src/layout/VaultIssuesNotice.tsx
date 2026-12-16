import type { VaultIssue } from "@tino/core";
import { useState } from "react";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { layoutMessages } from "./messages.ts";
import styles from "./VaultIssuesNotice.module.css";

type FolderBridge = { openStudies?: () => Promise<unknown> };

/** A ponte só existe no app instalado; no navegador, o botão da pasta dos estudos não aparece. */
function studiesOpener(): (() => void) | null {
  const openStudies = (globalThis as { tinoFolders?: FolderBridge }).tinoFolders?.openStudies;
  return typeof openStudies === "function" ? () => void openStudies() : null;
}

/**
 * Avisa que arquivos da pasta dos estudos estavam quebrados. O Tino já seguiu com o que deu para ler e preservou os originais;
 * o aviso explica o que houve, lista os caminhos e oferece abrir a pasta ou continuar.
 */
export function VaultIssuesNotice({ issues }: { issues: VaultIssue[] }) {
  const text = useMessages(layoutMessages).vaultIssues;
  const [dismissed, setDismissed] = useState<string | null>(null);
  const paths = [...new Set(issues.map((issue) => issue.path))];
  const signature = paths.join("\n");
  const openStudies = studiesOpener();
  if (paths.length === 0 || dismissed === signature) return null;

  return (
    <section className={styles.notice} role="alert" aria-label={text.title}>
      <p className={styles.title}>{text.title}</p>
      <p className={styles.body}>{text.body(paths.length)}</p>
      <ul className={styles.files} aria-label={text.filesLabel}>
        {paths.map((path) => (
          <li key={path}>
            <code>{path}</code>
          </li>
        ))}
      </ul>
      <p className={styles.body}>{text.hint}</p>
      <div className={styles.actions}>
        {openStudies ? (
          <Button variant="outline" onClick={openStudies}>
            {text.openStudies}
          </Button>
        ) : null}
        <Button variant="primary" onClick={() => setDismissed(signature)}>
          {text.dismiss}
        </Button>
      </div>
    </section>
  );
}
