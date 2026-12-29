import { type Ref, useId, useState } from "react";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { lessonMessages } from "./messages.ts";
import styles from "./ReasoningSteps.module.css";

/** A pergunta sobre o passo frágil do raciocínio, feita antes de mostrar a correção. */
export function FollowUpQuestion({
  question,
  pending,
  onSend,
  onSkip,
  ref,
}: {
  question: string;
  /** Enviando: o campo e os botões não respondem, mas guardam o foco para o caso de o envio falhar. */
  pending: boolean;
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
      <textarea ref={ref} aria-labelledby={questionId} className={styles.textarea} rows={4} value={text} readOnly={pending} onChange={(e) => setText(e.target.value)} />
      <div className={styles.actions}>
        <Button variant="primary" disabled={text.trim() === ""} aria-disabled={pending} onClick={() => !pending && onSend(text.trim())}>
          {t.followUp.send}
        </Button>
        <Button variant="ghost" aria-disabled={pending} onClick={() => !pending && onSkip()}>
          {t.followUp.skip}
        </Button>
      </div>
    </section>
  );
}
