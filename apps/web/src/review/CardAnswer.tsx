import type { AnswerCardResponse } from "@tino/core";
import { useMessages } from "../language/language.ts";
import { CodeText } from "../ui/CodeText.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { reviewMessages } from "./messages.ts";
import styles from "./ReviewCardView.module.css";

/** O que a resposta precisava ter e, quando a aula traz, a explicação. Só depois de responder; `id` marca os critérios. */
export function CardAnswer({ rubric, id }: { rubric: AnswerCardResponse["rubric"]; id: string }) {
  const t = useMessages(reviewMessages);
  return (
    <div className={styles.explain}>
      <div id={id}>
        <b>{t.card.expected}</b>
        <ul>
          {rubric.criteria.map((criterion) => (
            <li key={criterion}><CodeText>{criterion}</CodeText></li>
          ))}
        </ul>
      </div>
      {rubric.explanation ? (
        <div>
          <b>{t.card.why}</b> <Markdown>{rubric.explanation}</Markdown>
        </div>
      ) : null}
    </div>
  );
}
