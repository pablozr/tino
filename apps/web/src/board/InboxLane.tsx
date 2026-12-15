import type { BoardCard as Card } from "@tino/core";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { BoardCard } from "./BoardCard.tsx";
import { BoardColumn } from "./BoardColumn.tsx";
import styles from "./BoardLane.module.css";
import { boardMessages } from "./messages.ts";

export function InboxLane({ cards }: { cards: Card[] }) {
  const text = boardMessages[useLanguage()];
  if (cards.length === 0) return null;
  return (
    <section aria-label={text.inbox}>
      <header className={styles.header}>
        <Icon name="circleDashed" className={styles.headerIcon} />
        <h2 className={styles.title}>{text.inbox}</h2>
        <span className={styles.meta}>{text.savedCount(cards.length)}</span>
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
