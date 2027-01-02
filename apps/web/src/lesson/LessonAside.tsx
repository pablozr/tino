import { useEffect, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { useMessages } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { scrollToAnchor } from "../ui/motion.ts";
import styles from "./LessonAside.module.css";
import { lessonMessages } from "./messages.ts";
import type { lessonOutline } from "./outline.ts";

// A seção atual é a última cujo topo já entrou nos primeiros 40% da janela; no fim da rolagem, é a última de todas.
function useActiveIndex(anchors: string[]): number {
  const [active, setActive] = useState(0);
  const joined = anchors.join("|");
  useEffect(() => {
    function update(event?: Event) {
      const last = document.getElementById(joined.split("|").at(-1) ?? "");
      const box = event?.target;
      if (last && box instanceof Element && box.contains(last) && box.scrollTop > 0 && box.scrollHeight - box.scrollTop - box.clientHeight < 4) {
        setActive(joined.split("|").length - 1);
        return;
      }
      const tops = joined.split("|").map((anchor) => document.getElementById(anchor)?.getBoundingClientRect().top ?? Infinity);
      setActive(Math.max(0, tops.findLastIndex((top) => top <= window.innerHeight * 0.4)));
    }
    update();
    window.addEventListener("scroll", update, true);
    return () => window.removeEventListener("scroll", update, true);
  }, [joined]);
  return active;
}

type Entry = ReturnType<typeof lessonOutline>[number];

const stateIcons = { done: "check", fragile: "partial", open: "circleProgress", locked: "circle" } as const;

// O passo e o exercício mostram o que o aluno já fez; as outras seções, até onde a leitura chegou.
function entryIcon(entry: Entry, index: number, active: number, answered: boolean) {
  if (entry.state) return stateIcons[entry.state];
  if (entry.anchor === "exercicio") return answered ? "check" : index === active ? "circleProgress" : "circle";
  return index < active ? "check" : index === active ? "circleProgress" : "circle";
}

export function LessonAside({
  outline,
  courseId,
  lessonId,
  answered,
}: {
  outline: ReturnType<typeof lessonOutline>;
  courseId: string;
  lessonId: string;
  /** A resposta do exercício já foi enviada. */
  answered: boolean;
}) {
  const t = useMessages(lessonMessages);
  const active = useActiveIndex(outline.filter((entry) => entry.state !== "locked").map((entry) => entry.anchor));
  return (
    <aside aria-label={t.aside.title} className={styles.aside}>
      <span className={styles.heading}>{t.aside.title}</span>
      {outline.map((entry, index) => (
        <button
          key={entry.anchor}
          type="button"
          className={styles.item}
          disabled={entry.state === "locked"}
          aria-current={index === active ? "location" : undefined}
          onClick={() => scrollToAnchor(entry.anchor)}
        >
          <Icon name={entryIcon(entry, index, active, answered)} />
          <span className={styles.label}>{entry.label}</span>
          <StateNote state={entry.state} />
        </button>
      ))}
      <div className={styles.spacer} />
      <a href={routeHref({ screen: "study", courseId, lesson: lessonId })} className={styles.item}>
        <Icon name="tutor" />
        {t.aside.ask}
      </a>
    </aside>
  );
}

// O ícone não diz nada ao leitor de tela; o estado do passo vai por escrito.
function StateNote({ state }: { state: Entry["state"] }) {
  const t = useMessages(lessonMessages);
  return state === "done" || state === "fragile" ? <span className="sr-only">, {t.steps.state[state]}</span> : null;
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
  const t = useMessages(lessonMessages);
  return (
    <nav aria-label={t.aside.title} className={styles.line}>
      <span className={styles.lineHeading}>{t.aside.title}</span>
      {outline.map((entry) => (
        <button
          key={entry.anchor}
          type="button"
          className={styles.lineItem}
          disabled={entry.state === "locked"}
          onClick={() => scrollToAnchor(entry.anchor)}
        >
          {entry.label}
          <StateNote state={entry.state} />
        </button>
      ))}
      <a href={routeHref({ screen: "study", courseId, lesson: lessonId })} className={styles.lineItem}>
        {t.aside.ask}
      </a>
    </nav>
  );
}
