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

/** Os arquivos de uma versão mais nova do Tino têm aviso próprio: estão bons, e o conserto é atualizar o app. */
export function VaultIssuesNotice({ issues }: { issues: VaultIssue[] }) {
  const { newerFiles, vaultIssues } = useMessages(layoutMessages);
  return (
    <>
      <Notice issues={issues.filter(({ newer }) => newer)} text={newerFiles} />
      <Notice issues={issues.filter(({ newer }) => !newer)} text={vaultIssues} openLabel={vaultIssues.openStudies} />
    </>
  );
}

type NoticeText = { title: string; body: (count: number) => string; hint: string; filesLabel: string; dismiss: string };

/** O Tino já seguiu com o que deu para ler e preservou os originais: o aviso explica o que houve e lista os caminhos. */
function Notice({ issues, text, openLabel }: { issues: VaultIssue[]; text: NoticeText; openLabel?: string }) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const paths = [...new Set(issues.map((issue) => issue.path))];
  const signature = paths.join("\n");
  const openStudies = openLabel === undefined ? null : studiesOpener();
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
            {openLabel}
          </Button>
        ) : null}
        <Button variant="primary" onClick={() => setDismissed(signature)}>
          {text.dismiss}
        </Button>
      </div>
    </section>
  );
}
