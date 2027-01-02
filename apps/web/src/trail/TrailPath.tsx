import type { CourseEvidence, Trail } from "@tino/core";
import { Fragment, type ReactNode, useId } from "react";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { trailMessages } from "./messages.ts";
import styles from "./TrailPath.module.css";

const proofIcon = { none: "circleDashed", incomplete: "circleProgress", proven: "ok", review_due: "recall", wrong_last: "miss" } as const;

type TrailPathProps = {
  trail: Trail;
  /** A prova de cada aula; sem ela, o caminho aparece sem os estados. */
  evidence: CourseEvidence | undefined;
  nextId: string | undefined;
  /** A aula com o selo "Próximo passo": a próxima ou, antes dela, a base que o aluno precisa rever. */
  stepId: string | undefined;
  completed: string[];
  courseText: string[];
  /** A aula aberta; `detail` aparece embaixo dela. */
  open: string | undefined;
  onToggle: (lessonId: string) => void;
  detail: ReactNode;
  /** O que rever antes da próxima aula, mostrado logo acima dela. */
  beforeNext: ReactNode;
};

/** O estudo inteiro numa linha só. A linha e os discos dizem até onde a pessoa foi; o estado em palavras, o que ela provou. */
export function TrailPath({ trail, evidence, nextId, stepId, completed, courseText, open, onToggle, detail, beforeNext }: TrailPathProps) {
  const text = trailMessages[useLanguage()];
  const detailId = useId();
  // Sem próximo passo, a linha para na última aula já aberta: ela nunca pinta uma aula ainda fechada como feita.
  const stop = nextId
    ? trail.units.findIndex((unit) => unit.lessonId === nextId)
    : trail.units.findLastIndex((unit) => unit.nodes.some((node) => node.state !== "trancado"));
  return (
    <ol className={styles.path} aria-label={text.trailLabel(trail.title)}>
      {trail.units.map((unit, index) => {
        const next = unit.lessonId === stepId;
        const done = completed.includes(unit.lessonId);
        const proof = evidence?.lessons.find((lesson) => lesson.lessonId === unit.lessonId)?.state;
        const status = [proof ? text.states[proof] : null, unit.written ? null : text.planned, done ? text.completed : null].filter(Boolean).join(" · ");
        const isOpen = unit.lessonId === open;
        return (
          <Fragment key={unit.lessonId}>
            {unit.lessonId === nextId && beforeNext ? <li className={styles.stop} data-walked>{beforeNext}</li> : null}
            <li className={styles.stop} data-walked={index < stop || undefined} data-open={isOpen || undefined}>
              <span className={styles.disc} data-state={next ? "next" : done ? "done" : undefined}>
                {next ? <Icon name="play" /> : null}
              </span>
              <div className={styles.card}>
                <h2 className={styles.heading}>
                  <button type="button" className={styles.unit} aria-expanded={isOpen} aria-controls={isOpen ? detailId : undefined} onClick={() => onToggle(unit.lessonId)}>
                    <span className={styles.eyebrow}>
                      {text.unit(index + 1)}
                      {next ? <span className={styles.here}>{text.nextStep}</span> : null}
                    </span>
                    <span className={styles.title} lang={contentLang(unit.title, ...courseText)}>{unit.title}</span>
                    {status ? (
                      <span className={styles.status} data-proof={proof}>
                        {proof ? <Icon name={proofIcon[proof]} /> : null}
                        {status}
                      </span>
                    ) : null}
                  </button>
                </h2>
                {isOpen ? <div id={detailId} className={styles.detail}>{detail}</div> : null}
              </div>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
