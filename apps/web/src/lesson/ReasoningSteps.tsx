import type { FollowUp } from "@tino/core";
import { useMessages } from "../language/language.ts";
import { lessonMessages } from "./messages.ts";
import styles from "./ReasoningSteps.module.css";

/** O raciocínio da resposta passo a passo, com o que aconteceu na pergunta de aprofundamento. `reason` só existe logo depois do veredito: não é gravado. */
export function ReasoningSteps({ followUp, reason }: { followUp: FollowUp; reason?: string | undefined }) {
  const t = useMessages(lessonMessages);
  const { steps, reply, skipped, question } = followUp;

  return (
    <section aria-label={t.reasoning.label} className={styles.reasoning}>
      <h3 className={styles.title}>{t.reasoning.title}</h3>
      <ol className={styles.steps}>
        {steps.map((step) => (
          <li key={step.quote} className={step.gap === undefined ? styles.ok : styles.gap}>
            <q>{step.quote}</q> {step.gap === undefined ? t.reasoning.ok : t.reasoning.gap(step.gap)}
          </li>
        ))}
      </ol>
      {reply ? (
        <p className={styles.reply}>
          {t.reasoning.secondAnswer(reply.text)}{" "}
          <span className={styles.label}>{reply.verdict === null ? t.reasoning.noVerdict : t.reasoning.verdict[reply.verdict]}</span>{" "}
          {t.reasoning.firstAnswerOnly}
        </p>
      ) : null}
      {reply && reason !== undefined ? <p className={styles.reply}>{reason}</p> : null}
      {skipped ? <p className={styles.reply}>{t.reasoning.skipped(question)}</p> : null}
    </section>
  );
}
