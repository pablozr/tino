import type { FollowUp } from "@tino/core";
import styles from "./ReasoningSteps.module.css";

const VERDICT_LABEL = { fechou: "fechou o buraco", ainda_nao: "ainda não fechou" };

/** O raciocínio da resposta passo a passo, com o que aconteceu na pergunta de aprofundamento. */
export function ReasoningSteps({ followUp }: { followUp: FollowUp }) {
  const { steps, reply, skipped, question } = followUp;

  return (
    <section aria-label="Seu raciocínio" className={styles.reasoning}>
      <h3 className={styles.title}>Seu raciocínio</h3>
      <ol className={styles.steps}>
        {steps.map((step) => (
          <li key={step.quote} className={step.gap === undefined ? styles.ok : styles.gap}>
            <q>{step.quote}</q> {step.gap === undefined ? "ok" : `não se sustenta: ${step.gap}`}
          </li>
        ))}
      </ol>
      {reply ? (
        <p className={styles.reply}>
          Sua segunda resposta: “{reply.text}”{" "}
          <span className={styles.label}>{reply.verdict === null ? "sem veredito do avaliador" : VERDICT_LABEL[reply.verdict]}</span>
        </p>
      ) : null}
      {skipped ? <p className={styles.reply}>Você pulou a pergunta: {question}</p> : null}
    </section>
  );
}
