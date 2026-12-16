import { type Ref, useId, useState } from "react";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { lessonMessages } from "./messages.ts";
import styles from "./ReasoningSteps.module.css";

/** A pergunta sobre o passo frágil do raciocínio, feita antes de mostrar a correção. */
export function FollowUpQuestion({
  question,
  disabled,
  onSend,
  onSkip,
  ref,
}: {
  question: string;
  disabled: boolean;
  onSend: (text: string) => void;
  onSkip: () => void;
  /** O campo recebe o foco quando a pergunta aparece logo depois do envio. */
  ref?: Ref<HTMLTextAreaElement>;
}) {
  const t = useMessages(lessonMessages);
  const { lang } = useContentTags();
  const [text, setText] = useState("");
  const questionId = useId();

  return (
    <section aria-label={t.followUp.label} className={styles.reasoning}>
      <h3 className={styles.title}>{t.followUp.title}</h3>
      <p id={questionId} className={styles.reply} lang={lang(question)}>“{question}”</p>
      <textarea ref={ref} aria-labelledby={questionId} className={styles.textarea} rows={4} value={text} disabled={disabled} onChange={(e) => setText(e.target.value)} />
      <div className={styles.actions}>
        <Button variant="primary" disabled={disabled || text.trim() === ""} onClick={() => onSend(text.trim())}>
          {t.followUp.send}
        </Button>
        <Button variant="ghost" disabled={disabled} onClick={onSkip}>
          {t.followUp.skip}
        </Button>
      </div>
    </section>
  );
}
