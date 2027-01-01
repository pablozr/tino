import type { Trail, TrailNodeState, TrailUnit } from "@tino/core";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { trailMessages } from "./messages.ts";
import styles from "./TrailPath.module.css";

// Onde a fita passa em cada parada; o desenho se repete em aulas seguintes.
const BENDS = [34, 86, 52, 98, 40, 76];
const bendAt = (index: number) => BENDS[index % BENDS.length] ?? 34;

export const stateIcon = { firme: "check", fragil: "recall", andamento: "circleProgress", liberado: "circle", trancado: "lock" } as const;

export function unitState(unit: TrailUnit): TrailNodeState {
  const states = unit.nodes.map((node) => node.state);
  if (states.every((state) => state === "trancado")) return "trancado";
  if (states.every((state) => state === "firme")) return "firme";
  if (states.includes("fragil")) return "fragil";
  return states.includes("andamento") || states.includes("firme") ? "andamento" : "liberado";
}

/**
 * O estudo inteiro num caminho só. A fita vai do começo até onde a pessoa parou e termina no corte em V de um marcador;
 * dali em diante o caminho é pontilhado. Cada trecho é um SVG que estica com a altura da própria aula.
 */
export function TrailPath({ trail, selected, onSelect }: { trail: Trail; selected: string; onSelect: (lessonId: string) => void }) {
  const text = trailMessages[useLanguage()];
  // Sem próximo passo, a fita para na última aula já aberta: ela nunca pinta uma aula trancada como feita.
  const stop = trail.next
    ? trail.units.findIndex((unit) => unit.lessonId === trail.next?.lessonId)
    : trail.units.findLastIndex((unit) => unitState(unit) !== "trancado");
  return (
    <ol className={styles.path} aria-label={text.trailLabel(trail.title)}>
      {trail.units.map((unit, index) => {
        const state = unitState(unit);
        const next = trail.next !== null && index === stop;
        const curve = `M${bendAt(index)} 0C${bendAt(index)} 50 ${bendAt(index + 1)} 50 ${bendAt(index + 1)} 100`;
        const firm = unit.nodes.filter((node) => node.state === "firme").length;
        const weak = unit.nodes.filter((node) => node.state === "fragil").length;
        return (
          <li key={unit.lessonId} className={styles.stop}>
            {index < trail.units.length - 1 ? (
              <svg className={styles.stretch} viewBox="0 0 132 100" preserveAspectRatio="none" aria-hidden="true">
                {index < stop ? (
                  <>
                    <path d={curve} className={styles.ribbonEdge} />
                    <path d={curve} className={styles.ribbon} />
                    <path d={curve} className={styles.ribbonShine} />
                  </>
                ) : (
                  <path d={curve} className={styles.ahead} />
                )}
              </svg>
            ) : null}
            <svg className={styles.marker} viewBox="0 0 132 88" aria-hidden="true">
              {next ? <path d="M0 0H15V52L7.5 44 0 52Z" transform={`translate(${bendAt(index) - 7.5} 36)`} className={styles.tail} /> : null}
            </svg>
            <span className={styles.disc} data-state={next ? "next" : state} data-bend={index % BENDS.length}>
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
