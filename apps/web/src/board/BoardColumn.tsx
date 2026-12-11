import type { ReactElement } from "react";
import styles from "./BoardLane.module.css";

export const columnKeys = ["saved", "todo", "week", "done"] as const;
export type ColumnKey = (typeof columnKeys)[number];
export const columnLabels: Record<ColumnKey, string> = { saved: "Guardado", todo: "A fazer", week: "Esta semana", done: "Feito" };

/** Uma coluna de uma faixa. Para o leitor de tela é um título com o nome da coluna e uma lista de cartões. */
export function BoardColumn({ column, cards }: { column: ColumnKey; cards: ReactElement[] }) {
  return (
    <div className={styles.column}>
      {cards.length > 0 ? (
        <>
          <h3 className="sr-only">{columnLabels[column]}</h3>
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
