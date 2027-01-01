import type { Trail, TrailNodeState, TrailUnit } from "@tino/core";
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

/** O estudo inteiro numa linha só: cheia e colorida até onde a pessoa parou, apagada dali em diante. */
export function TrailPath({ trail, selected, onSelect }: { trail: Trail; selected: string; onSelect: (lessonId: string) => void }) {
  const text = trailMessages[useLanguage()];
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
        return (
          <li key={unit.lessonId} className={styles.stop} data-walked={index < stop || undefined}>
            <span className={styles.disc} data-state={next ? "next" : state}>
              <Icon name={next ? "play" : stateIcon[state]} />
            </span>
            <button type="button" className={styles.unit} aria-pressed={unit.lessonId === selected} onClick={() => onSelect(unit.lessonId)}>
              <span className={styles.eyebrow}>
                {text.unit(index + 1)}
                {next ? <span className={styles.here}>{text.nextStep}</span> : null}
              </span>
              <span className={styles.title}>{unit.title}</span>
              <span className={styles.status} data-state={state}>
                {weak > 0 ? text.toReview(weak) : firm > 0 ? text.firmOf(firm, unit.nodes.length) : text.states[state]}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
