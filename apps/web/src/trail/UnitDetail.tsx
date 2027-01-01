import type { Trail, TrailUnit } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { trailMessages } from "./messages.ts";
import { stateIcon, unitState } from "./TrailPath.tsx";
import styles from "./UnitDetail.module.css";

type UnitDetailProps = { trail: Trail; unit: TrailUnit; courseText: string[]; reviewToday: boolean; onRequest: () => void };

/** A aula aberta no caminho: como está cada conceito e o passo seguinte. */
export function UnitDetail({ trail, unit, courseText, reviewToday, onRequest }: UnitDetailProps) {
  const text = trailMessages[useLanguage()];
  const all = trail.units.flatMap((item) => item.nodes);
  const state = unitState(unit);
  const open = unit.nodes.filter((node) => node.state !== "trancado");
  const target = open.find((node) => node.id === trail.next?.nodeId) ?? open.find((node) => node.state === "fragil") ?? open[0];
  const review = target?.state === "fragil" && reviewToday;
  const lessonHref = routeHref({ screen: "lesson", courseId: trail.courseId, lessonId: unit.lessonId });
  // Aula sem conceitos no mapa é o próprio nó: listá-lo só repetiria o título.
  const concepts = unit.nodes.filter((node) => !node.lessonOnly);
  return (
    <>
      {unit.written ? null : <p className={styles.note}>{text.notWritten}</p>}
      {concepts.length > 0 ? (
        <ul className={styles.concepts}>
          {concepts.map((node) => {
            const missing = node.state === "trancado" ? all.filter((other) => node.requires.includes(other.id) && other.state !== "firme" && other.state !== "andamento") : [];
            return (
              <li key={node.id} className={styles.concept} data-state={node.state}>
                <Icon name={stateIcon[node.state]} />
                <span className={styles.label}>
                  <span lang={contentLang(node.label, ...courseText)}>{node.label}</span>
                  {missing.length > 0 ? <span className={styles.needs}>{text.needs(missing.map((item) => item.label).join(", "))}</span> : null}
                </span>
                <span className={styles.state}>{text.states[node.state]}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {target || unit.written ? (
        <div className={styles.actions}>
          {review ? <a href={routeHref({ screen: "review", courseId: trail.courseId, lessonId: unit.lessonId })} className={styles.action}>{text.review}</a> : null}
          {unit.written ? (
            <a href={lessonHref} className={target && !review ? styles.action : styles.secondary}>{state === "liberado" ? text.balloon : text.openLesson}</a>
          ) : review ? null : (
            <Button variant="primary" onClick={onRequest}>{text.request}</Button>
          )}
        </div>
      ) : null}
    </>
  );
}
