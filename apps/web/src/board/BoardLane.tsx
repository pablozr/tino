import type { BoardCard as Card, BoardLane as Lane } from "@tino/core";
import { useLanguage } from "../language/language.ts";
import { BoardCard } from "./BoardCard.tsx";
import { BoardColumn, columnKeys } from "./BoardColumn.tsx";
import styles from "./BoardLane.module.css";
import { idleLabel } from "./format.ts";
import { boardMessages } from "./messages.ts";

// Com faixa, `lanes` tem um curso e o cabeçalho aparece. Sem faixas, `lanes` traz todos os cursos juntos
// e `inbox` (os guardados sem assunto) entra na coluna Guardado.
export function BoardLane({ lanes, titled, inbox = [] }: { lanes: Lane[]; titled: boolean; inbox?: Card[] }) {
  const language = useLanguage();
  const text = boardMessages[language];
  const lane = lanes[0];
  const idle = lane ? idleLabel(lane.idleDays, language) : null;
  return (
    <section aria-label={titled ? lane?.title : text.allSubjects}>
      {titled && lane ? (
        <header className={styles.header}>
          <h2 className={styles.title}>{lane.title}</h2>
          <span className={styles.meta}>
            {[text.lessonsDone(lane.done, lane.total), lane.accuracy === null ? null : text.accuracy(lane.accuracy), idle].filter(Boolean).join(" · ")}
          </span>
        </header>
      ) : null}
      <div className={styles.columns}>
        {columnKeys.map((key) => (
          <BoardColumn
            key={key}
            column={key}
            cards={[
              ...(key === "saved" ? inbox.map((card) => <BoardCard key={card.id} card={card} column={key} courseTitle="" inbox />) : []),
              ...lanes.flatMap((item) =>
                item.columns[key].map((card) => <BoardCard key={`${item.courseId}/${card.id}`} card={card} column={key} courseTitle={item.title} />),
              ),
            ]}
          />
        ))}
      </div>
    </section>
  );
}
