import type { BoardCard as Card } from "@tino/core";
import { Icon } from "../ui/Icon.tsx";
import { BoardCard } from "./BoardCard.tsx";
import { BoardColumn } from "./BoardColumn.tsx";
import styles from "./BoardLane.module.css";

export function InboxLane({ cards }: { cards: Card[] }) {
  if (cards.length === 0) return null;
  return (
    <section aria-label="Sem assunto">
      <header className={styles.header}>
        <Icon name="circleDashed" className={styles.headerIcon} />
        <h2 className={styles.title}>Sem assunto</h2>
        <span className={styles.meta}>{cards.length === 1 ? "1 guardado" : `${cards.length} guardados`}</span>
      </header>
      <div className={styles.columns}>
        <BoardColumn column="saved" cards={cards.map((card) => <BoardCard key={card.id} card={card} column="saved" courseTitle="" inbox />)} />
        <div />
        <div />
        <div />
      </div>
    </section>
  );
}
