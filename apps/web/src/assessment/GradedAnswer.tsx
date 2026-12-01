import type { CriterionResult } from "@tino/core";
import { useState } from "react";
import { Icon } from "../ui/Icon.tsx";
import { markEvidence } from "./evidence.ts";
import styles from "./GradedAnswer.module.css";

const verdictView = {
  atendido: { icon: "ok", label: "Atendido", tone: "ok" },
  parcial: { icon: "partial", label: "Parcial", tone: "partial" },
  nao_atendido: { icon: "miss", label: "Não atendido", tone: "miss" },
} as const;

/** A resposta com a evidência marcada e a lista de critérios; passar o mouse liga o trecho ao critério. */
export function GradedAnswer({ text, criteria }: { text: string; criteria: CriterionResult[] }) {
  const [hl, setHl] = useState<number | null>(null);
  return (
    <>
      <div className={styles.block}>
        <span className={styles.label}>Sua resposta · os trechos marcados são a evidência que o avaliador usou</span>
        <div className={styles.answer}>
          {markEvidence(text, criteria).map((segment, index) => {
            const i = segment.criterion;
            if (i === null) return segment.text;
            return (
              <mark
                key={index}
                className={styles[verdictView[criteria[i]!.verdict].tone]}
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
        <span className={styles.label}>Critérios</span>
        <div className={styles.criteria}>
          {criteria.map((result, i) => {
            const view = verdictView[result.verdict];
            return (
              <div key={result.criterion} className={styles.crit} data-hl={hl === i} onMouseEnter={() => setHl(i)} onMouseLeave={() => setHl(null)}>
                <Icon name={view.icon} className={styles.critIcon} />
                <span className={styles.name}>{result.criterion}</span>
                <span className={`${styles.verdict} ${styles[view.tone]}`}>{view.label}</span>
                {result.verdict !== "atendido" ? <span className={styles.why}>{result.justification}</span> : null}
                {result.evidence.trim() !== "" ? (
                  <span className={styles.ev}>"{result.evidence}"</span>
                ) : (
                  <span className={`${styles.ev} ${styles.none}`}>Sem trecho na resposta</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
