import type { CriterionResult } from "@tino/core";
import { useState } from "react";
import { useMessages } from "../language/language.ts";
import { CodeText } from "../ui/CodeText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { markEvidence } from "./evidence.ts";
import styles from "./GradedAnswer.module.css";
import { assessmentMessages } from "./messages.ts";

const verdictTone = {
  atendido: "ok",
  parcial: "partial",
  nao_atendido: "miss",
} as const;

/** A resposta com a evidência marcada e a lista de critérios; passar o mouse liga o trecho ao critério. */
export function GradedAnswer({ text, criteria }: { text: string; criteria: CriterionResult[] }) {
  const t = useMessages(assessmentMessages);
  const [hl, setHl] = useState<number | null>(null);
  return (
    <>
      <div className={styles.block}>
        <span className={styles.label}>{t.graded.answerLabel}</span>
        <div className={styles.answer}>
          {markEvidence(text, criteria).map((segment, index) => {
            const i = segment.criterion;
            if (i === null) return segment.text;
            return (
              <mark
                key={index}
                className={styles[verdictTone[criteria[i]!.verdict]]}
                data-hl={hl === i}
                onMouseEnter={() => setHl(i)}
                onMouseLeave={() => setHl(null)}
              >
                {segment.text}
                <sup>{i + 1}</sup>
              </mark>
            );
          })}
        </div>
      </div>
      <div className={styles.block}>
        <span className={styles.label}>{t.graded.criteria}</span>
        <div className={styles.criteria}>
          {criteria.map((result, i) => {
            const tone = verdictTone[result.verdict];
            return (
              <div key={result.criterion} className={styles.crit} data-hl={hl === i} onMouseEnter={() => setHl(i)} onMouseLeave={() => setHl(null)}>
                <Icon name={tone} className={styles.critIcon} />
                <span className={styles.name}><CodeText>{result.criterion}</CodeText></span>
                <span className={`${styles.verdict} ${styles[tone]}`}>{t.graded.verdict[result.verdict]}</span>
                {result.verdict !== "atendido" ? <span className={styles.why}><CodeText>{result.justification}</CodeText></span> : null}
                {result.evidence.trim() !== "" ? (
                  <span className={styles.ev}>"{result.evidence}"</span>
                ) : (
                  <span className={`${styles.ev} ${styles.none}`}>{t.graded.noEvidence}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
