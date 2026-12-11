import { Button } from "../ui/Button.tsx";
import { emptyMessage } from "./format.ts";
import styles from "./TodayScreen.module.css";

export function TodayEmpty({
  needsInterview,
  hasCourse,
  onStart,
}: {
  needsInterview: boolean;
  hasCourse: boolean;
  onStart: () => void;
}) {
  return (
    <section aria-label="Sessão de hoje" className={styles.empty}>
      <p className={styles.secondary}>{emptyMessage(needsInterview, hasCourse)}</p>
      <div>
        <Button variant="primary" onClick={onStart}>
          Começar a conversa
        </Button>
      </div>
    </section>
  );
}
