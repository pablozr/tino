import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { emptyMessage } from "./format.ts";
import { todayMessages } from "./messages.ts";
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
  const text = todayMessages[language];
  return (
    <section aria-label={text.sessionLabel} className={styles.empty}>
      {nextReview ? <p className={styles.nextReview}>{nextReview}</p> : null}
      <p className={styles.secondary}>{emptyMessage(needsInterview, hasCourse, language)}</p>
      <div>
        <Button variant="primary" onClick={onStart}>
          {needsInterview || !hasCourse ? text.startFirstStudy : text.startConversation}
        </Button>
      </div>
    </section>
  );
}
