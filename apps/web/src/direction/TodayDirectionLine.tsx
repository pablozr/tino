import { routeHref } from "../app/routes.ts";
import { useMessages } from "../language/language.ts";
import { useOverview } from "../layout/useOverview.ts";
import styles from "../today/TodayScreen.module.css";
import { directionMessages } from "./messages.ts";
import { useDirectionRun, useDirections, useRoutine } from "./useDirections.ts";

/** Uma linha em Agora para não perder o fio do Rumo: a pesquisa, a escolha pendente ou os dias de estudo. */
export function TodayDirectionLine() {
  const text = useMessages(directionMessages).today;
  const { run } = useDirectionRun();
  const directions = useDirections().data;
  const routine = useRoutine().data;
  const courses = useOverview().data?.courses ?? [];
  if (run?.kind === "research" && run.state === "running") {
    return <p className={styles.secondary}><a className={styles.whyLink} href={routeHref({ screen: "direction" })}>{text.researching}</a></p>;
  }
  if (directions?.latest && !directions.current && !run) {
    return <p className={styles.secondary}>{text.ready} <a className={styles.whyLink} href={routeHref({ screen: "direction" })}>{text.choose}</a></p>;
  }
  const noRoutine = routine !== undefined && routine.issue === null && routine.routine.days.length === 0;
  if (!noRoutine || !courses.some((course) => course.done > 0)) return null;
  return <p className={styles.secondary}><a className={styles.whyLink} href={routeHref({ screen: "direction", week: true })}>{text.routine}</a></p>;
}
