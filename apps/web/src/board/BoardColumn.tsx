import type { ReactElement } from "react";
import styles from "./BoardLane.module.css";

export const columnKeys = ["saved", "todo", "week", "done"] as const;
type ColumnKey = (typeof columnKeys)[number];
export const columnLabels: Record<ColumnKey, string> = { saved: "Guardado", todo: "A fazer", week: "Esta semana", done: "Feito" };

/**
 * Uma coluna de uma faixa: um título com o nome da coluna e uma lista de cartões.
 * Com espaço, o título fica só para o leitor de tela (a linha de cabeçalhos do Quadro já mostra os nomes);
 * em quadro estreito as colunas empilham e o título aparece, com a contagem só visual.
 */
export function BoardColumn({ column, cards }: { column: ColumnKey; cards: ReactElement[] }) {
  return (
    <div className={styles.column}>
      {cards.length > 0 ? (
        <>
          <h3 className={styles.columnTitle}>
            {columnLabels[column]}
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
      ) : null}
    </div>
  );
}
