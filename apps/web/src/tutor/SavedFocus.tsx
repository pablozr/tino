import { Icon } from "../ui/Icon.tsx";
import { savedAge } from "../board/format.ts";
import { useBoard } from "../board/useBoard.ts";
import styles from "./SavedFocus.module.css";

export function SavedFocus({ id, fallback }: { id: string; fallback?: React.ReactNode }) {
  const board = useBoard().data;
  const card = [...(board?.inbox ?? []), ...(board?.lanes.flatMap((lane) => lane.columns.saved) ?? [])].find((item) => item.id === `saved:${id}`);
  if (!card?.saved) return board ? fallback ?? null : null;
  return (
    <div className={styles.focus}>
      <Icon name={card.saved.kind === "link" ? "link" : "note"} />
      <span className={styles.label}>Guardado em foco</span>
      <span>{card.title}</span>
      <span className={styles.age}>{savedAge(card.saved.savedAt, new Date()).replace(/^guardado /, "")}</span>
    </div>
  );
}
