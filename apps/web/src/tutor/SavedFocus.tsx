import { useEffect } from "react";
import { Icon } from "../ui/Icon.tsx";
import { savedAge } from "../board/format.ts";
import { useBoard } from "../board/useBoard.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { tutorMessages } from "./messages.ts";
import styles from "./SavedFocus.module.css";

export function SavedFocus({ id, fallback, onReady }: { id: string; fallback?: React.ReactNode; onReady?: () => void }) {
  const language = useLanguage();
  const { data: board, isSuccess, fetchStatus } = useBoard();
  const card = [...(board?.inbox ?? []), ...(board?.lanes.flatMap((lane) => lane.columns.saved) ?? [])].find((item) => item.id === `saved:${id}`);
  useEffect(() => {
    if (isSuccess && fetchStatus === "idle" && card?.saved) onReady?.();
  }, [isSuccess, fetchStatus, card, onReady]);
  if (!card?.saved) return board ? fallback ?? null : null;
  return (
    <div className={styles.focus}>
      <Icon name={card.saved.kind === "link" ? "link" : "note"} />
      <span className={styles.label}>{tutorMessages[language].screen.savedInFocus}</span>
      <span lang={contentLang(card.title)}>{card.title}</span>
      <span className={styles.age}>{savedAge(card.saved.savedAt, new Date(), language).replace(/^(guardado|saved) /, "")}</span>
    </div>
  );
}
