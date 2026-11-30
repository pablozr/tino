import type { BoardCard as Card } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import styles from "./BoardCard.module.css";
import { cardHint } from "./format.ts";

export function BoardCard({ card, column, courseTitle }: { card: Card; column: "saved" | "todo" | "week" | "done"; courseTitle: string }) {
  const href = card.lessonRef
    ? routeHref({ screen: "lesson", ...card.lessonRef })
    : routeHref({ screen: "tutor", draft: `Escreva a aula "${card.title}" do curso ${courseTitle}` });
  const hint = cardHint(card, column);
  return (
    <a href={href} className={`${styles.card} ${card.kind === "planned" || column === "done" ? styles.muted : ""}`}>
      <span className={styles.title}>{card.title}</span>
      {hint ? <span className={`${styles.hint} ${column === "week" ? styles.today : ""}`}>{hint}</span> : null}
    </a>
  );
}
