import { type Ref, useId, useState } from "react";
import { Button } from "../ui/Button.tsx";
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
  const [text, setText] = useState("");
  const questionId = useId();

  return (
    <section aria-label="Pergunta sobre o raciocínio" className={styles.reasoning}>
      <h3 className={styles.title}>Antes da correção, uma pergunta sobre o seu raciocínio</h3>
      <p id={questionId} className={styles.reply}>“{question}”</p>
      <textarea ref={ref} aria-labelledby={questionId} className={styles.textarea} rows={4} value={text} disabled={disabled} onChange={(e) => setText(e.target.value)} />
      <div className={styles.actions}>
        <Button variant="primary" disabled={disabled || text.trim() === ""} onClick={() => onSend(text.trim())}>
          Enviar
        </Button>
        <Button variant="ghost" disabled={disabled} onClick={onSkip}>
          Pular e ver a correção
        </Button>
      </div>
    </section>
  );
}
