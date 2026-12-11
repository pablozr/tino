import { useEffect, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { Icon } from "../ui/Icon.tsx";
import styles from "./LessonAside.module.css";
import type { lessonOutline } from "./outline.ts";

// A seção atual é a última cujo topo já passou da barra de topo.
function useActiveIndex(anchors: string[]): number {
  const [active, setActive] = useState(0);
  const joined = anchors.join("|");
  useEffect(() => {
    function update() {
      const tops = joined.split("|").map((anchor) => document.getElementById(anchor)?.getBoundingClientRect().top ?? Infinity);
      setActive(Math.max(0, tops.findLastIndex((top) => top <= 120)));
    }
    update();
    window.addEventListener("scroll", update, true);
    return () => window.removeEventListener("scroll", update, true);
  }, [joined]);
  return active;
}

export function LessonAside({
  outline,
  fileName,
  filePath,
  courseId,
  lessonId,
}: {
  outline: ReturnType<typeof lessonOutline>;
  fileName: string;
  filePath: string;
  courseId: string;
  lessonId: string;
}) {
  const active = useActiveIndex(outline.map((entry) => entry.anchor));
  return (
    <aside aria-label="Nesta aula" className={styles.aside}>
      <span className={styles.heading}>Nesta aula</span>
      {outline.map((entry, index) => (
        <button
          key={entry.anchor}
          type="button"
          className={styles.item}
          aria-current={index === active ? "location" : undefined}
          onClick={() => document.getElementById(entry.anchor)?.scrollIntoView({ behavior: "smooth" })}
        >
          <Icon name={index < active ? "check" : index === active ? "circleProgress" : "circle"} />
          <span className={styles.label}>{entry.label}</span>
        </button>
      ))}
      <div className={styles.spacer} />
      <span className={styles.file} title={filePath}>
        <Icon name="lesson" />
        <span className={styles.label}>{fileName}</span>
      </span>
      <a href={routeHref({ screen: "study", courseId, lesson: lessonId })} className={styles.item}>
        <Icon name="tutor" />
        Perguntar sobre esta aula
      </a>
    </aside>
  );
}

// Na janela estreita o "Nesta aula" lateral some e o sumário vira esta linha acima do título.
export function LessonOutlineLine({
  outline,
  courseId,
  lessonId,
}: {
  outline: ReturnType<typeof lessonOutline>;
  courseId: string;
  lessonId: string;
}) {
  return (
    <nav aria-label="Nesta aula" className={styles.line}>
      <span className={styles.lineHeading}>Nesta aula</span>
      {outline.map((entry) => (
        <button
          key={entry.anchor}
          type="button"
          className={styles.lineItem}
          onClick={() => document.getElementById(entry.anchor)?.scrollIntoView({ behavior: "smooth" })}
        >
          {entry.label}
        </button>
      ))}
      <a href={routeHref({ screen: "study", courseId, lesson: lessonId })} className={styles.lineItem}>
        Perguntar sobre esta aula
      </a>
    </nav>
  );
}
