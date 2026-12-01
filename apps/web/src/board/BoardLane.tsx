import type { BoardCard as Card, BoardLane as Lane } from "@tino/core";
import { BoardCard } from "./BoardCard.tsx";
import styles from "./BoardLane.module.css";
import { idleLabel } from "./format.ts";

const columnKeys = ["saved", "todo", "week", "done"] as const;

// Com faixa, `lanes` tem um curso e o cabeçalho aparece. Sem faixas, `lanes` traz todos os cursos juntos
// e `inbox` (os guardados sem assunto) entra na coluna Guardado.
export function BoardLane({ lanes, titled, inbox = [] }: { lanes: Lane[]; titled: boolean; inbox?: Card[] }) {
  const lane = lanes[0];
  const idle = lane ? idleLabel(lane.idleDays) : null;
  return (
    <section aria-label={titled ? lane?.title : "Todos os assuntos"}>
      {titled && lane ? (
        <header className={styles.header}>
          <h2 className={styles.title}>{lane.title}</h2>
          <span className={styles.meta}>
            {[`${lane.done} de ${lane.total} aulas`, lane.accuracy === null ? null : `acerto ${lane.accuracy}%`, idle].filter(Boolean).join(" · ")}
          </span>
        </header>
      ) : null}
      <div className={styles.columns}>
        {columnKeys.map((key) => (
          <div key={key} className={styles.column}>
            {key === "saved" ? inbox.map((card) => <BoardCard key={card.id} card={card} column={key} courseTitle="" inbox />) : null}
            {lanes.flatMap((item) =>
              item.columns[key].map((card) => <BoardCard key={`${item.courseId}/${card.id}`} card={card} column={key} courseTitle={item.title} />),
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
