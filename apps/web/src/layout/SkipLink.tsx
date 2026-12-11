import type { MouseEvent } from "react";
import styles from "./SkipLink.module.css";

export const contentId = "conteudo";

// O hash é a rota do app; o link só move o foco para o conteúdo, sem mexer na rota.
export function skipToContent(event: Pick<MouseEvent, "preventDefault">) {
  event.preventDefault();
  document.getElementById(contentId)?.focus();
}

// Primeiro item da página: escondido até receber foco, pula a barra lateral.
export function SkipLink() {
  return (
    <a href={`#${contentId}`} className={styles.skip} onClick={skipToContent}>
      Pular para o conteúdo
    </a>
  );
}
