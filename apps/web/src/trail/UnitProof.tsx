import type { EvidenceAnswer, Language, LessonEvidence } from "@tino/core";
import { dayMs, shortDate, startOfDay } from "../board/format.ts";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { trailMessages } from "./messages.ts";
import styles from "./UnitProof.module.css";

const resultIcon = { right: "ok", partial: "partial", wrong: "miss", pending: "clock" } as const;

/** A conta da aula em uma frase e, recolhidas, as respostas de onde ela saiu. */
export function UnitProof({ evidence, completed }: { evidence: LessonEvidence; completed: boolean }) {
  const language = useLanguage();
  const text = trailMessages[language];
  const { answers } = evidence;
  return (
    <div className={styles.proof}>
      <p>{proofText(evidence, completed, language)}</p>
      {answers.length > 0 ? (
        <details className={styles.fold}>
          <summary>
            <Icon name="chevron" />
            {text.answers(answers.length)}
          </summary>
          <ol className={styles.answers}>
            {answers.toReversed().map((answer, index) => {
              const why = answerNote(answer, language);
              return (
                <li key={index}>
                  <time dateTime={answer.at}>{shortDate(answer.at, language)}</time>
                  <Icon name={resultIcon[answer.result]} />
                  <span>{`${text.source[answer.source]}: ${text.result[answer.result]}`}</span>
                  {why ? <span className={styles.why}>{why}</span> : null}
                </li>
              );
            })}
          </ol>
        </details>
      ) : null}
    </div>
  );
}

function proofText({ state, proof, cards }: LessonEvidence, completed: boolean, language: Language): string {
  const text = trailMessages[language].proof;
  if (state === "none") return completed ? text.onlyRead : text.noAnswers;
  if (state === "review_due") return text.reviewDue;
  const count = state === "wrong_last" ? text.wrongLast(proof) : state === "proven" ? text.proven(proof) : text.incomplete(proof);
  // Com cartão vencido não há o que esperar.
  if (cards.due > 0 || cards.nextReviewAt === null) return count;
  const days = Math.round((startOfDay(new Date(cards.nextReviewAt)) - startOfDay(new Date())) / dayMs);
  return `${count} ${text.nextCard(days)}`;
}

function answerNote({ result, reason, daysSincePrevious }: EvidenceAnswer, language: Language): string | null {
  const text = trailMessages[language];
  if (result === "pending") return null;
  if (reason !== null) return text.reason[reason];
  return daysSincePrevious === null ? text.counted : text.countedAfter(daysSincePrevious);
}
