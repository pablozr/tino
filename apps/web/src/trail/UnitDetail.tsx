import type { LessonEvidence, Trail, TrailUnit } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { useLessonPart } from "../lesson/useLessonPart.ts";
import { Button } from "../ui/Button.tsx";
import { trailMessages } from "./messages.ts";
import styles from "./UnitDetail.module.css";
import { UnitProof } from "./UnitProof.tsx";

type UnitDetailProps = {
  trail: Trail;
  unit: TrailUnit;
  evidence: LessonEvidence | undefined;
  completed: boolean;
  next: boolean;
  courseText: string[];
  reviewToday: boolean;
  onRequest: () => void;
};

/** A aula aberta no caminho: a conta da prova, o que ela cobre e o passo seguinte. */
export function UnitDetail({ trail, unit, evidence, completed, next, courseText, reviewToday, onRequest }: UnitDetailProps) {
  const text = trailMessages[useLanguage()];
  const all = trail.units.flatMap((item) => item.nodes);
  const fresh = unit.nodes.every((node) => node.state === "liberado" || node.state === "trancado");
  // A próxima aula está sempre ao alcance, mesmo com a base por rever.
  const open = next || unit.nodes.some((node) => node.state !== "trancado");
  const lessonHref = routeHref({ screen: "lesson", courseId: trail.courseId, lessonId: unit.lessonId });
  const started = useLessonPart(unit.written && !completed ? { courseId: trail.courseId, lessonId: unit.lessonId } : null)?.started === true;
  // Aula sem conceitos no mapa é o próprio nó: listá-lo só repetiria o título.
  const concepts = unit.nodes.filter((node) => !node.lessonOnly);
  return (
    <>
      {unit.written ? null : <p className={styles.note}>{text.notWritten}</p>}
      {evidence && (unit.written || evidence.answers.length > 0) ? <UnitProof evidence={evidence} completed={completed} /> : null}
      {unit.unlinked?.map((base) => (
        <p key={`${base.lessonId}/${base.concept}`} className={styles.note}>{text.unlinked(base.concept, base.title)}</p>
      ))}
      {concepts.length > 0 ? (
        <div>
          <h3 className={styles.subtitle}>{text.concepts}</h3>
          <ul className={styles.concepts}>
            {concepts.map((node) => {
              const missing = node.state === "trancado" ? all.filter((other) => node.requires.includes(other.id) && other.state !== "firme" && other.state !== "andamento") : [];
              return (
                <li key={node.id}>
                  <span lang={contentLang(node.label, ...courseText)}>{node.label}</span>
                  {missing.length > 0 ? <span className={styles.needs}>{text.needs(missing.map((item) => item.label).join(", "))}</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {open || unit.written || reviewToday ? (
        <div className={styles.actions}>
          {reviewToday ? <a href={routeHref({ screen: "review", courseId: trail.courseId, lessonId: unit.lessonId })} className={styles.action}>{text.review}</a> : null}
          {unit.written ? (
            <a href={lessonHref} className={open && !reviewToday ? styles.action : styles.secondary}>{started ? text.resume : fresh && open ? text.balloon : text.openLesson}</a>
          ) : reviewToday ? null : (
            <Button variant="primary" onClick={onRequest}>{text.request}</Button>
          )}
        </div>
      ) : null}
    </>
  );
}
