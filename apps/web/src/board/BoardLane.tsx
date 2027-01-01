import type { BoardCard as Card, BoardLane as Lane } from "@tino/core";
import { useId } from "react";
import { contentLang } from "../language/content-language.ts";
import { Cover } from "../covers/Cover.tsx";
import { useLanguage } from "../language/language.ts";
import { BoardCard } from "./BoardCard.tsx";
import { BoardColumn, columnKeys } from "./BoardColumn.tsx";
import styles from "./BoardLane.module.css";
import { idleLabel } from "./format.ts";
import { boardMessages } from "./messages.ts";

// Com faixa, `lanes` tem um curso e o cabeçalho aparece. Sem faixas, `lanes` traz todos os cursos juntos
// e `inbox` (os guardados sem assunto) entra na coluna Guardado.
export function BoardLane({ lanes, titled, columns = columnKeys, inbox = [] }: { lanes: Lane[]; titled: boolean; columns?: readonly (typeof columnKeys)[number][]; inbox?: Card[] }) {
  const language = useLanguage();
  const text = boardMessages[language];
  const titleId = useId();
  const lane = lanes[0];
  const idle = lane ? idleLabel(lane.idleDays, language) : null;
  // Títulos das aulas, do plano e dos guardados do mesmo curso dão a pista para um título de faixa curto.
  // Os cartões de revisão trazem texto da interface ("Review · 3 cards"), então ficam fora da pista.
  const laneCards = lane
    ? [...lane.columns.saved, ...lane.columns.todo, ...lane.columns.week, ...lane.columns.done]
        .filter((card) => card.kind !== "recall")
        .map((card) => card.title)
    : [];
  const laneLang = lane ? contentLang(lane.title, ...laneCards) : undefined;
  return (
    <section aria-label={titled && lane ? undefined : text.allSubjects} aria-labelledby={titled && lane ? titleId : undefined}>
      {titled && lane ? (
        <header className={styles.header}>
          <Cover mini id={lane.courseId} title={lane.title} className={styles.cover} />
          <h2 id={titleId} className={styles.title} lang={laneLang}>{lane.title}</h2>
          <span className={styles.meta}>
            {[text.lessonsDone(lane.done, lane.total), lane.accuracy === null ? null : text.accuracy(lane.accuracy), idle].filter(Boolean).join(" · ")}
          </span>
        </header>
      ) : null}
      <div className={styles.columns}>
        {columns.map((key) => (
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
