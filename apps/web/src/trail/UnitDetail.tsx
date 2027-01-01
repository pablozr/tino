import type { Trail, TrailNode, TrailUnit } from "@tino/core";
import { Cover } from "../covers/Cover.tsx";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { trailMessages } from "./messages.ts";
import { stateIcon, unitState } from "./TrailPath.tsx";
import styles from "./UnitDetail.module.css";

/** A aula escolhida no caminho: o que ela ensina, como está cada conceito e o passo seguinte. */
export function UnitDetail({ trail, unit, hrefFor }: { trail: Trail; unit: TrailUnit; hrefFor: (node: TrailNode, unit: TrailUnit) => string | null }) {
  const text = trailMessages[useLanguage()];
  const nodes = trail.units.flatMap((item) => item.nodes);
  const open = unit.nodes.filter((node) => node.state !== "trancado");
  const target = open.find((node) => node.id === trail.next?.nodeId) ?? open.find((node) => node.state === "fragil") ?? open[0];
  const href = target ? hrefFor(target, unit) : null;
  const action = !unit.written ? text.request : href?.startsWith("#/revisao") ? text.review : unitState(unit) === "liberado" ? text.balloon : text.openLesson;
  return (
    <section aria-live="polite" aria-label={unit.title} className={styles.card}>
      <div className={styles.head}>
        <div>
          <p className={styles.eyebrow}>{text.unit(trail.units.indexOf(unit) + 1)}</p>
          <h2 className={styles.title}>{unit.title}</h2>
          {unit.written ? null : <p className={styles.note}>{text.notWritten}</p>}
        </div>
        <Cover mini id={trail.courseId} title={trail.title} className={styles.cover} />
      </div>
      <ul className={styles.concepts}>
        {unit.nodes.map((node) => {
          const missing = node.state === "trancado" ? nodes.filter((other) => node.requires.includes(other.id) && other.state !== "firme" && other.state !== "andamento") : [];
          return (
            <li key={node.id} className={styles.concept} data-state={node.state}>
              <Icon name={stateIcon[node.state]} />
              <span className={styles.label}>
                {node.label}
                {missing.length > 0 ? <span className={styles.needs}>{text.needs(missing.map((item) => item.label).join(", "))}</span> : null}
              </span>
              <span className={styles.state}>{text.states[node.state]}</span>
            </li>
          );
        })}
      </ul>
      {href ? <a href={href} className={styles.action}>{action}</a> : null}
    </section>
  );
}
