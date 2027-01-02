import type { Assessment } from "@tino/core";
import { VERDICT_WEIGHT } from "@tino/core/assessment/assessment.schema.ts";
import type { Ref } from "react";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import styles from "./ExerciseResult.module.css";
import { lessonMessages } from "./messages.ts";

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

/** Nota do exercício: anel, o que ficou certo e o que falta, e de onde veio cada parte da nota. Recebe o foco logo depois do envio (`ref`). */
export function ExerciseResult({ assessment, ref }: { assessment: Assessment; ref?: Ref<HTMLElement> }) {
  const t = useMessages(lessonMessages);
  const { option, criteria } = assessment;
  const met = criteria.filter((c) => c.verdict === "atendido");
  const missing = criteria.filter((c) => c.verdict !== "atendido");
  const names = (list: typeof criteria) => list.map((c) => `${c.criterion.replace(/\.$/, "")}${c.verdict === "parcial" ? ` (${t.result.inPart})` : ""}`).join("; ");

  if (assessment.status === "pendente") {
    return (
      <section ref={ref} tabIndex={-1} aria-label={t.result.label} className={styles.result}>
        <div className={styles.ring}>
          <Ring score={null} />
        </div>
        <div className={styles.body}>
          <div className={styles.title}>{t.result.pendingTitle}</div>
          <div className={styles.tally}>
            {option ? (
              <span>
                <Dot tone={option.correct ? "ok" : "miss"} />
                {option.correct ? t.result.pendingOptionCorrect : t.result.pendingOptionWrong}
              </span>
            ) : null}
            <span>{t.result.pendingText}</span>
          </div>
          <div className={styles.meta}>{t.result.pendingMeta}</div>
        </div>
      </section>
    );
  }

  const score = assessment.score ?? 0;
  const textScore = criteria.length > 0 ? Math.round((criteria.reduce((sum, c) => sum + VERDICT_WEIGHT[c.verdict], 0) / criteria.length) * 100) : null;
  // Resposta sem texto: o resultado diz que faltou a explicação e se ela entrou na nota (só entra quando a aula pede o texto).
  const unexplained = assessment.answer.text.trim() === "" && criteria.length === 0;
  const optionScore = option?.correct ? 100 : 0;
  const counted = option === null || score !== optionScore;
  // Só a opção não prova que a pessoa sabe explicar: sem número, para o 100 não parecer domínio.
  const optionOnly = unexplained && !counted && option?.correct === true;
  const optionLabel = option ? (option.correct ? t.result.optionCorrect : t.result.optionWrong) : null;
  const explanation = criteria.length === 0 ? null : missing.length === 0 ? t.result.explanationComplete : criteria.every((c) => c.verdict === "nao_atendido") ? t.result.explanationMissed : t.result.explanationPartly;
  const title = [optionLabel, explanation, unexplained ? t.result.noExplanation : null].filter((part) => part !== null).join("; ");
  const meta = [
    option && !optionOnly ? t.result.optionMeta(option.correct, optionScore) : null,
    textScore === null ? null : t.result.textMeta(textScore),
    unexplained && (counted || option?.correct) ? t.result.noExplanationMeta(counted) : null,
    option && (textScore !== null || (unexplained && counted)) ? t.result.average(score) : null,
    assessment.gradedBy?.by === "grader" ? t.result.gradedByGrader : null,
    assessment.gradedBy?.by === "core" ? t.result.gradedByCore : null,
  ].filter((part) => part !== null);

  return (
    <section ref={ref} tabIndex={-1} aria-label={t.result.label} className={styles.result}>
      {optionOnly ? null : (
        <div className={styles.ring}>
          <Ring score={score} />
          <span aria-label={t.result.scoreAria(score)}>{score}</span>
        </div>
      )}
      <div className={styles.body}>
        <div className={styles.title}>{optionOnly ? t.result.optionOnly : title === "" ? t.result.graded : t.result.gradedWith(title)}</div>
        {criteria.length > 0 ? (
          <div className={styles.points}>
            {met.length > 0 ? (
              <span>
                <Dot tone="ok" />
                <b>{t.result.met}</b> <span lang={contentLang(names(met))}>{names(met)}</span>
              </span>
            ) : null}
            {missing.length > 0 ? (
              <span>
                <Dot tone={missing.some((c) => c.verdict === "nao_atendido") ? "miss" : "partial"} />
                <b>{t.result.missing}</b> <span lang={contentLang(names(missing))}>{names(missing)}</span>
              </span>
            ) : null}
          </div>
        ) : null}
        <div className={styles.meta}>{meta.join(" · ")}</div>
      </div>
    </section>
  );
}
