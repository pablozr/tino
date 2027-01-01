import type { OverviewResponse } from "@tino/core";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { currentTheme, setTheme } from "../appearance/theme.ts";
import { Cover } from "../covers/Cover.tsx";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { layoutMessages } from "../layout/messages.ts";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { matchItems } from "./match.ts";
import { searchMessages } from "./messages.ts";
import styles from "./SearchDialog.module.css";

type Item = { key: string; name: string; detail?: string | undefined; lang?: string | undefined; mark: ReactNode; run: () => void };

const go = (href: string) => () => {
  location.hash = href;
};

/**
 * Busca do Ctrl K. O foco fica sempre no campo; as setas mudam a opção ativa (aria-activedescendant).
 * O <dialog> nativo prende o foco, fecha com Esc e devolve o foco a quem abriu.
 */
export function SearchDialog({ overview, onClose }: { overview: OverviewResponse | undefined; onClose: () => void }) {
  const text = useMessages(searchMessages);
  const { screens } = useMessages(layoutMessages);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const courses = overview?.courses ?? [];
  const asked = query.trim();
  const nextTheme = currentTheme() === "dark" ? "light" : "dark";
  const studies: Item[] = courses.map((course) => ({
    key: course.id,
    name: course.title,
    detail: text.progress(course.done, course.total),
    lang: contentLang(course.title, ...course.lessons.map((lesson) => lesson.title)),
    mark: <Cover id={course.id} title={course.title} mini className={styles.cover} />,
    run: go(routeHref({ screen: "study", courseId: course.id })),
  }));
  const lessons: Item[] = courses.flatMap((course) =>
    course.lessons.map((lesson, index) => ({
      key: `${course.id}/${lesson.id}`,
      name: lesson.title,
      detail: text.lessonOf(index + 1, course.title),
      lang: contentLang(lesson.title, course.title, lesson.summary),
      mark: <Icon name={course.completed.includes(lesson.id) ? "check" : "lesson"} />,
      run: go(routeHref({ screen: "lesson", courseId: course.id, lessonId: lesson.id })),
    })),
  );
  const places: Item[] = [
    ...(["today", "tutor", "board", "settings"] as const).map((screen) => ({
      key: screen,
      name: screens[screen],
      mark: <Icon name={screen} />,
      run: go(routeHref({ screen })),
    })),
    // Sem busca, uma linha por trilha só repetiria a lista de estudos.
    ...(asked ? courses.map((course) => ({
      key: `trail-${course.id}`,
      name: text.trail(course.title),
      mark: <Icon name="book" />,
      run: go(routeHref({ screen: "trail", courseId: course.id })),
    })) : []),
  ];
  const actions: Item[] = [
    { key: "theme", name: text[nextTheme], mark: <Icon name={nextTheme === "light" ? "sun" : "moon"} />, run: () => setTheme(nextTheme) },
  ];
  const ask: Item[] = asked
    ? [{ key: "ask", name: text.ask(asked), mark: <Icon name="tutor" />, run: go(routeHref({ screen: "tutor", draft: asked })) }]
    : [];

  const found = [
    { title: text.groups.studies, items: asked ? matchItems(studies, asked).slice(0, 5) : studies.filter((_, index) => !courses[index]?.archived).slice(0, 4) },
    { title: text.groups.lessons, items: asked ? matchItems(lessons, asked).slice(0, 6) : [] },
    { title: text.groups.screens, items: matchItems(places, asked).slice(0, 5) },
    { title: text.groups.actions, items: [...matchItems(actions, asked), ...ask] },
  ].filter((group) => group.items.length > 0);
  const flat = found.flatMap((group) => group.items);
  const nothing = asked !== "" && flat.length === ask.length;
  const optionId = (key: string) => `${id}-${key.replace(/[^\w-]/g, "_")}`;

  const choose = (item: Item | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };
  const move = (index: number) => {
    const next = (index + flat.length) % flat.length;
    setActive(next);
    list.current?.querySelectorAll('[role="option"]')[next]?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") move(active + 1);
    else if (event.key === "ArrowUp") move(active - 1);
    else if (event.key === "Enter") choose(flat[active]);
    else return;
    event.preventDefault();
  };

  return (
    <dialog
      ref={dialog}
      aria-label={text.label}
      className={styles.dialog}
      onClose={onClose}
      onClick={(event) => {
        // O clique no fundo chega com o próprio dialog como alvo.
        if (event.target === dialog.current) dialog.current?.close();
      }}
      // Os atalhos das telas escutam a janela; com a busca aberta, as teclas são só dela.
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className={styles.box}>
        <div className={styles.field}>
          <Icon name="search" />
          <input
            autoFocus
            type="text"
            role="combobox"
            aria-label={text.label}
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={flat[active] ? optionId(flat[active].key) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            placeholder={text.placeholder}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
        </div>
        {nothing ? <p className={styles.empty}>{text.empty}</p> : null}
        <div ref={list} id={`${id}-list`} role="listbox" aria-label={text.label} className={styles.list}>
          {found.map((group) => (
            <div key={group.title} role="group" aria-label={group.title}>
              <div className={styles.group} aria-hidden="true">{group.title}</div>
              {group.items.map((item) => {
                const index = flat.indexOf(item);
                return (
                  <div
                    key={item.key}
                    id={optionId(item.key)}
                    role="option"
                    aria-selected={index === active}
                    className={styles.option}
                    onPointerMove={() => setActive(index)}
                    onClick={() => choose(item)}
                  >
                    <span className={styles.mark}>{item.mark}</span>
                    <span className={styles.name} lang={item.lang}>{item.name}</span>
                    {item.detail ? <span className={styles.detail}>{item.detail}</span> : null}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <p role="status" className="sr-only">{asked ? text.results(flat.length) : ""}</p>
        <div className={styles.hints} aria-hidden="true">
          <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> {text.hints.move}</span>
          <span><Kbd>Enter</Kbd> {text.hints.open}</span>
          <span><Kbd>Esc</Kbd> {text.hints.close}</span>
        </div>
      </div>
    </dialog>
  );
}
