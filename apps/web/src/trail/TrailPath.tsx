import type { Trail, TrailNodeState, TrailUnit } from "@tino/core";
import { type ReactNode, useId } from "react";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { trailMessages } from "./messages.ts";
import styles from "./TrailPath.module.css";

export const stateIcon = { firme: "check", fragil: "recall", andamento: "circleProgress", liberado: "circle", trancado: "lock" } as const;

export function unitState(unit: TrailUnit): TrailNodeState {
  const states = unit.nodes.map((node) => node.state);
  if (states.every((state) => state === "trancado")) return "trancado";
  if (states.every((state) => state === "firme")) return "firme";
  if (states.includes("fragil")) return "fragil";
  return states.includes("andamento") || states.includes("firme") ? "andamento" : "liberado";
}

type TrailPathProps = {
  trail: Trail;
  completed: string[];
  courseText: string[];
  /** A aula aberta; `detail` aparece embaixo dela. */
  open: string | undefined;
  onToggle: (lessonId: string) => void;
  detail: ReactNode;
};

/** O estudo inteiro numa linha só: cheia e colorida até onde a pessoa parou, apagada dali em diante. */
export function TrailPath({ trail, completed, courseText, open, onToggle, detail }: TrailPathProps) {
  const text = trailMessages[useLanguage()];
  const detailId = useId();
  // Sem próximo passo, a linha para na última aula já aberta: ela nunca pinta uma aula trancada como feita.
  const stop = trail.next
    ? trail.units.findIndex((unit) => unit.lessonId === trail.next?.lessonId)
    : trail.units.findLastIndex((unit) => unitState(unit) !== "trancado");
  return (
    <ol className={styles.path} aria-label={text.trailLabel(trail.title)}>
      {trail.units.map((unit, index) => {
        const state = unitState(unit);
        const next = trail.next !== null && index === stop;
        const firm = unit.nodes.filter((node) => node.state === "firme").length;
        const weak = unit.nodes.filter((node) => node.state === "fragil").length;
        const status = [
          weak > 0 ? text.toReview(weak) : firm > 0 ? text.firmOf(firm, unit.nodes.length) : text.states[state],
          unit.written ? null : text.planned,
          completed.includes(unit.lessonId) ? text.completed : null,
        ];
        const isOpen = unit.lessonId === open;
        return (
          <li key={unit.lessonId} className={styles.stop} data-walked={index < stop || undefined} data-open={isOpen || undefined}>
            <span className={styles.disc} data-state={next ? "next" : state}>
              <Icon name={next ? "play" : stateIcon[state]} />
            </span>
            <div className={styles.card}>
              <h2 className={styles.heading}>
                <button type="button" className={styles.unit} aria-expanded={isOpen} aria-controls={isOpen ? detailId : undefined} onClick={() => onToggle(unit.lessonId)}>
                  <span className={styles.eyebrow}>
                    {text.unit(index + 1)}
                    {next ? <span className={styles.here}>{text.nextStep}</span> : null}
                  </span>
                  <span className={styles.title} lang={contentLang(unit.title, ...courseText)}>{unit.title}</span>
                  <span className={styles.status} data-state={state}>{status.filter(Boolean).join(" · ")}</span>
                </button>
              </h2>
              {isOpen ? <div id={detailId} className={styles.detail}>{detail}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
