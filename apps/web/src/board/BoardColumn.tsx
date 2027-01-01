import type { ReactElement } from "react";
import { useLanguage } from "../language/language.ts";
import styles from "./BoardLane.module.css";
import { boardMessages } from "./messages.ts";

export const columnKeys = ["saved", "todo", "week", "done"] as const;
type ColumnKey = (typeof columnKeys)[number];

/**
 * Uma coluna de uma faixa: um título com o nome da coluna e uma lista de cartões.
 * Com espaço, o título fica só para o leitor de tela (a linha de cabeçalhos do Quadro já mostra os nomes);
 * em quadro estreito as colunas empilham e o título aparece, com a contagem só visual.
 */
export function BoardColumn({ column, cards }: { column: ColumnKey; cards: ReactElement[] }) {
  const language = useLanguage();
  const labels = boardMessages[language].columns;
  return (
    <div className={styles.column}>
      {cards.length > 0 ? (
        <>
          <h3 className={styles.columnTitle}>
            {labels[column]}
            <span className={styles.columnCount} aria-hidden="true">
              {cards.length}
            </span>
          </h3>
          <ul className={styles.list}>
            {cards.map((card, index) => (
              <li key={card.key ?? index}>{card}</li>
            ))}
          </ul>
        </>
      ) : (
        <p className={styles.vacant}>{boardMessages[language].vacant[column]}</p>
      )}
    </div>
  );
}
