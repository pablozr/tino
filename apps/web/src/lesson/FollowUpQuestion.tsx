import { type Ref, useId, useState } from "react";
import { useMessages } from "../language/language.ts";
import { keepDraft, readDraft } from "../tutor/draftStore.ts";
import { Button } from "../ui/Button.tsx";
import { CodeText } from "../ui/CodeText.tsx";
import { lessonMessages } from "./messages.ts";
import styles from "./ReasoningSteps.module.css";

/** A pergunta sobre o passo frágil do raciocínio, feita antes de mostrar a correção. */
export function FollowUpQuestion({
  question,
  draftKey,
  pending,
  onSend,
  onSkip,
  ref,
}: {
  question: string;
  /** Onde guardar o que foi escrito até o envio dar certo; quem envia também limpa. */
  draftKey: string;
  /** Enviando: o campo e os botões não respondem, mas guardam o foco para o caso de o envio falhar. */
  pending: boolean;
  onSend: (text: string) => void;
  onSkip: () => void;
  /** O campo recebe o foco quando a pergunta aparece logo depois do envio. */
  ref?: Ref<HTMLTextAreaElement>;
}) {
  const t = useMessages(lessonMessages);
  const [text, setTextState] = useState(() => readDraft(draftKey));
  const setText = (value: string) => {
    setTextState(value);
    keepDraft(draftKey, value);
  };
  const questionId = useId();

  return (
    <section aria-label={t.followUp.label} className={styles.reasoning}>
      <h3 className={styles.title}>{t.followUp.title}</h3>
      <p id={questionId} className={styles.reply}>“<CodeText>{question}</CodeText>”</p>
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
