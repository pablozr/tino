import { Component, useEffect, useRef, type ErrorInfo, type ReactNode } from "react";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import styles from "./ErrorBoundary.module.css";
import { appMessages } from "./messages.ts";

type FoldersBridge = { openLogs?: () => Promise<unknown> };

/** A ponte só existe no app instalado; no navegador, o botão da pasta de logs não aparece. */
function logsOpener(): (() => void) | null {
  const openLogs = (globalThis as { tinoFolders?: FoldersBridge }).tinoFolders?.openLogs;
  return typeof openLogs === "function" ? () => void openLogs() : null;
}

/** Tela inteira quando uma tela quebra: o título recebe o foco para o leitor de tela anunciar, e o Tab chega às ações. */
export function ErrorScreen({ onReload = () => location.reload() }: { onReload?: () => void }) {
  const text = useMessages(appMessages).error;
  const title = useRef<HTMLHeadingElement>(null);
  const openLogs = logsOpener();
  useEffect(() => {
    title.current?.focus();
  }, []);
  return (
    <main className={styles.page}>
      <div className={styles.panel}>
        <BookArt />
        <h1 ref={title} tabIndex={-1} className={styles.title}>
          {text.title}
        </h1>
        <p className={styles.text}>{text.text}</p>
        <div className={styles.actions}>
          <Button variant="primary" onClick={onReload}>
            <Icon name="retry" />
            {text.reload}
          </Button>
          {openLogs ? (
            <Button variant="outline" className={styles.secondary} onClick={openLogs}>
              <Icon name="folder" />
              {text.openLogs}
            </Button>
          ) : null}
        </div>
      </div>
    </main>
  );
}

/** Livro aberto decorativo, nos tons da tela; em alto contraste, segue as cores do sistema. */
function BookArt() {
  return (
    <svg className={styles.book} width="220" height="120" viewBox="0 0 220 120" aria-hidden="true">
      <ellipse className={styles.ground} cx="110" cy="112" rx="73" ry="3" />
      <path className={styles.accentLine} d="M20 74C-4 65 6 43 22 48C37 53 28 67 18 57C6 46 26 21 60 28" strokeDasharray="3 5" />
      <path className={styles.accentLine} d="M194 44Q210 46 216 62" strokeDasharray="3 5" />
      <path className={styles.accentDeep} d="M58 19l13 9-14 5 4-6z" />
      <path className={styles.accentLine} d="M179 19v12M173 25h12M194 32v6M191 35h6" strokeWidth="2" />
      <path className={`${styles.cover} ${styles.ink}`} d="M29 49Q72 42 110 61Q142 41 191 49Q194 50 194 53V97Q194 101 190 100Q149 94 120 106Q110 112 100 106Q73 95 30 100Q26 101 26 97V53Q26 50 29 49Z" strokeWidth="2" />
      <path className={`${styles.shade} ${styles.ink}`} d="M33 46Q76 39 110 54Q151 39 187 46V94Q148 88 110 103Q71 88 33 94Z" />
      <path className={`${styles.paper} ${styles.ink}`} d="M38 40Q78 34 110 51Q143 34 182 40V89Q145 84 110 101Q75 84 38 89Z" />
      <path className={`${styles.paper} ${styles.ink}`} d="M44 33Q87 32 110 51V101Q84 81 44 83Z" />
      <path className={`${styles.paper} ${styles.ink}`} d="M110 51Q138 31 176 33V83Q140 82 110 101Z" />
      <path className={styles.soft} d="M55 47q18 0 39 9M55 56q18 0 32 6M55 65q18 0 35 8M155 47l11-1M153 56l13-1M151 65l15-1" strokeWidth="1.7" />
      <path className={`${styles.tape} ${styles.ink}`} d="M146 36Q147 35 157 34V96L150 90L143 99V41Z" strokeWidth="1.4" />
      <path className={`${styles.paper} ${styles.ink}`} d="M110 51Q118 24 144 11Q147 10 147 13V64Q124 75 110 101Z" />
      <path className={styles.soft} d="M121 48Q127 38 136 33M121 58Q127 48 136 43M121 68Q126 60 130 58" strokeWidth="1.65" />
    </svg>
  );
}

/** Uma tela quebrada não derruba o app inteiro: o React troca a árvore por esta tela até recarregar. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  /** O detalhe técnico fica no console; a tela não mostra erro, pilha nem nome de componente. */
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Tela do Tino falhou", error, info.componentStack);
  }

  render() {
    return this.state.failed ? <ErrorScreen /> : this.props.children;
  }
}
