import type { FollowUp } from "@tino/core";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { useMessages } from "../language/language.ts";
import { lessonMessages } from "./messages.ts";
import styles from "./ReasoningSteps.module.css";

/** O raciocínio da resposta passo a passo, com o que aconteceu na pergunta de aprofundamento. */
export function ReasoningSteps({ followUp }: { followUp: FollowUp }) {
  const t = useMessages(lessonMessages);
  const { lang } = useContentTags();
  const { steps, reply, skipped, question } = followUp;

  return (
    <section aria-label={t.reasoning.label} className={styles.reasoning}>
      <h3 className={styles.title}>{t.reasoning.title}</h3>
      <ol className={styles.steps}>
        {steps.map((step) => (
          <li key={step.quote} className={step.gap === undefined ? styles.ok : styles.gap}>
            <q lang={lang(step.quote)}>{step.quote}</q>{" "}
            {step.gap === undefined ? (
              t.reasoning.ok
            ) : (
              <>
                {t.reasoning.gap} <span lang={lang(step.gap)}>{step.gap}</span>
              </>
            )}
          </li>
        ))}
      </ol>
      {reply ? (
        <p className={styles.reply}>
          {t.reasoning.secondAnswer} <span lang={lang(reply.text)}>“{reply.text}”</span>{" "}
          <span className={styles.label}>{reply.verdict === null ? t.reasoning.noVerdict : t.reasoning.verdict[reply.verdict]}</span>
        </p>
      ) : null}
      {skipped ? (
        <p className={styles.reply}>
          {t.reasoning.skipped} <span lang={lang(question ?? "")}>{question}</span>
        </p>
      ) : null}
    </section>
  );
}
