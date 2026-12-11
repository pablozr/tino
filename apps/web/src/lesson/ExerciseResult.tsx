import type { Assessment } from "@tino/core";
import { VERDICT_WEIGHT } from "@tino/core/assessment/assessment.schema.ts";
import type { Ref } from "react";
import styles from "./ExerciseResult.module.css";

const RADIUS = 28;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function Dot({ tone }: { tone: "ok" | "partial" | "miss" }) {
  return <i className={styles.dot} style={{ background: `var(--${tone})` }} />;
}

function Ring({ score }: { score: number | null }) {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" className={score === null ? styles.spin : undefined}>
      <circle cx="32" cy="32" r={RADIUS} fill="none" stroke="var(--border)" strokeWidth="4" />
      {score === null ? (
        <circle cx="32" cy="32" r={RADIUS} fill="none" stroke="var(--progress-mid)" strokeWidth="4" strokeLinecap="round" strokeDasharray="40 136" />
      ) : (
        <circle
          cx="32"
          cy="32"
          r={RADIUS}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          transform="rotate(-90 32 32)"
        />
      )}
    </svg>
  );
}

/** Nota do exercício: anel, contagem por veredito e de onde veio cada parte da nota. Recebe o foco logo depois do envio (`ref`). */
export function ExerciseResult({ assessment, ref }: { assessment: Assessment; ref?: Ref<HTMLElement> }) {
  const { option, criteria } = assessment;
  const count = (verdict: (typeof criteria)[number]["verdict"]) => criteria.filter((c) => c.verdict === verdict).length;

  if (assessment.status === "pendente") {
    return (
      <section ref={ref} tabIndex={-1} aria-label="Nota" className={styles.result}>
        <div className={styles.ring}>
          <Ring score={null} />
        </div>
        <div className={styles.body}>
          <div className={styles.title}>Correção pendente</div>
          <div className={styles.tally}>
            {option ? (
              <span>
                <Dot tone={option.correct ? "ok" : "miss"} />
                {option.correct ? "Opção certa" : "Opção errada"}
              </span>
            ) : null}
            <span>Texto aguardando o avaliador</span>
          </div>
          <div className={styles.meta}>O avaliador corrige o texto no próximo lote. Você pode seguir para o próximo passo.</div>
        </div>
      </section>
    );
  }

  const score = assessment.score ?? 0;
  const textScore = criteria.length > 0 ? Math.round((criteria.reduce((sum, c) => sum + VERDICT_WEIGHT[c.verdict], 0) / criteria.length) * 100) : null;
  const optionLabel = option ? (option.correct ? "opção certa" : "opção errada") : null;
  const title = [optionLabel, textScore === null ? null : `texto ${textScore}`].filter((part) => part !== null).join(", ");
  const meta = [
    option ? `Opção ${option.correct ? "certa" : "errada"}: ${option.correct ? 100 : 0}` : null,
    textScore === null ? null : `texto: ${textScore} (atendido 1, parcial ½)`,
    option && textScore !== null ? `média ${score}` : null,
    assessment.gradedBy?.by === "grader" ? "corrigido por um avaliador separado, que não viu a conversa" : null,
    assessment.gradedBy?.by === "core" ? "conferido pelo app" : null,
  ].filter((part) => part !== null);

  return (
    <section ref={ref} tabIndex={-1} aria-label="Nota" className={styles.result}>
      <div className={styles.ring}>
        <Ring score={score} />
        <span aria-label={`Nota ${score} de 100`}>{score}</span>
      </div>
      <div className={styles.body}>
        <div className={styles.title}>{title === "" ? "Corrigida" : `Corrigida · ${title}`}</div>
        {criteria.length > 0 ? (
          <div className={styles.tally}>
            <span>
              <Dot tone="ok" />
              <b>{count("atendido")}</b> {count("atendido") === 1 ? "atendido" : "atendidos"}
            </span>
            <span>
              <Dot tone="partial" />
              <b>{count("parcial")}</b> {count("parcial") === 1 ? "parcial" : "parciais"}
            </span>
            <span>
              <Dot tone="miss" />
              <b>{count("nao_atendido")}</b> {count("nao_atendido") === 1 ? "não atendido" : "não atendidos"}
            </span>
          </div>
        ) : null}
        <div className={styles.meta}>{meta.join(" · ")}</div>
      </div>
    </section>
  );
}
