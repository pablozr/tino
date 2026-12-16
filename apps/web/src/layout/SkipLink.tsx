import type { MouseEvent } from "react";
import { useMessages } from "../language/language.ts";
import { layoutMessages } from "./messages.ts";
import styles from "./SkipLink.module.css";

export const contentId = "conteudo";

// O hash é a rota do app; o link só move o foco para o conteúdo, sem mexer na rota.
export function skipToContent(event: Pick<MouseEvent, "preventDefault">) {
  event.preventDefault();
  document.getElementById(contentId)?.focus();
}

// Primeiro item da página: escondido até receber foco, pula a barra lateral.
export function SkipLink() {
  const text = useMessages(layoutMessages);
  return (
    <a href={`#${contentId}`} className={styles.skip} onClick={skipToContent}>
      {text.skip}
    </a>
  );
}
