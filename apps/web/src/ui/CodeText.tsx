import styles from "./CodeText.module.css";

const CODE = /```[^\n`]*\n([\s\S]*?)\n?[ \t]*```|(?<!`)`([^`\n]+)`(?!`)/g;

/**
 * Pergunta ou opção escrita pelo autor: só as crases viram código; o resto sai literal. Não é `Markdown` porque ele
 * descarta `List<String>` como HTML e não cabe em título nem em botão. `oneLine` junta o bloco na linha (listas).
 */
export function CodeText({ children, oneLine = false }: { children: string; oneLine?: boolean }) {
  const parts = [];
  let end = 0;
  for (const match of children.matchAll(CODE)) {
    const [whole, block, inline] = match;
    const isBlock = block !== undefined && !oneLine;
    const before = children.slice(end, match.index);
    parts.push(before, <code key={match.index} className={isBlock ? styles.block : styles.inline}>{block ?? inline}</code>);
    end = match.index + whole.length;
  }
  return <>{parts}{children.slice(end)}</>;
}
