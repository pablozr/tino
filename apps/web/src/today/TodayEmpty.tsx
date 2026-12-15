import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { emptyMessage } from "./format.ts";
import styles from "./TodayScreen.module.css";

export function TodayEmpty({
  needsInterview,
  hasCourse,
  nextReview,
  onStart,
}: {
  needsInterview: boolean;
  hasCourse: boolean;
  nextReview?: string | undefined;
  onStart: () => void;
}) {
  const language = useLanguage();
  return (
    <section aria-label="Sessão de hoje" className={styles.empty}>
      {nextReview ? <p className={styles.nextReview}>{nextReview}</p> : null}
      <p className={styles.secondary}>{emptyMessage(needsInterview, hasCourse, language)}</p>
      <div>
        <Button variant="primary" onClick={onStart}>
          {needsInterview || !hasCourse ? "Criar meu primeiro estudo" : "Começar a conversa"}
        </Button>
      </div>
    </section>
  );
}
