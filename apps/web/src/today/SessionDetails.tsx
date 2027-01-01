import type { SessionItem, TodaySession } from "@tino/core";
import { useState } from "react";
import { flushSync } from "react-dom";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { todayMessages } from "./messages.ts";
import { RecallPanel } from "./RecallPanel.tsx";
import { SessionList, sessionRowSelector } from "./SessionList.tsx";
import styles from "./TodayScreen.module.css";

function focusRow(item: SessionItem) {
  document.querySelector<HTMLElement>(sessionRowSelector(item.id))?.focus();
}

/** A sessão inteira de hoje, recolhida: o passo de agora já está acima. Abre no clique ou com j/k e as setas. */
export function SessionDetails({ session, startOpen, onRecallDone }: { session: TodaySession; startOpen: boolean; onRecallDone: (id: string) => void }) {
  const text = todayMessages[useLanguage()];
  const [open, setOpen] = useState(startOpen);
  const [selectedId, setSelectedId] = useState<string>();
  const [recallId, setRecallId] = useState<string>();
  const { items } = session;
  const pending = items.filter((item) => item.status === "pending");
  const [current] = pending;
  const recall = items.find((item) => item.id === recallId);

  function openItem(item: SessionItem) {
    if (item.kind === "lesson") {
      location.hash = routeHref({ screen: "lesson", ...item.lessonRef, from: "today" });
    } else if (item.kind === "recall") {
      setRecallId(item.id);
    } else if (item.kind === "review") {
      location.hash = routeHref({ screen: "review", ...item.lessonRef });
    }
  }

  function move(event: KeyboardEvent, step: number) {
    event.preventDefault();
    const index = items.findIndex((item) => item.id === selectedId);
    // A primeira tecla só chega à lista, na linha da vez; as seguintes andam por ela.
    const next = index === -1 ? (current ?? items[0]) : items[Math.min(items.length - 1, Math.max(0, index + step))];
    if (!next) return;
    // Recolhida, a linha não recebe foco: a lista abre antes.
    flushSync(() => {
      setOpen(true);
      setSelectedId(next.id);
    });
    focusRow(next);
  }

  useHotkey(["ArrowDown", "j"], (event) => move(event, 1));
  useHotkey(["ArrowUp", "k"], (event) => move(event, -1));

  return (
    <section aria-label={text.sessionLabel}>
      <details className={styles.session} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          <Icon name="chevron" className={styles.chevron} />
          {text.sessionLabel}{" "}
          <span className={styles.count}>
            {current ? text.sessionSummary(pending.length, pending.reduce((sum, item) => sum + item.minutes, 0)) : text.sessionDone}
          </span>
        </summary>
        <div className={styles.sessionBody}>
          <p className={styles.rationale} lang={contentLang(session.rationale)}>{session.rationale}</p>
          {session.notice ? <p className={styles.notice}>{session.notice}</p> : null}
          {session.generation.state === "running" ? <p className={styles.notice}>{text.adjusting}</p> : null}
          <SessionList items={items} selectedId={selectedId ?? current?.id} currentId={current?.id} onSelect={setSelectedId} onOpen={openItem} />
          <a href={routeHref({ screen: "tutor", ask: "ordem" })} className={styles.whyLink}>
            {text.whyOrder}
          </a>
          {recall?.kind === "recall" ? (
            <RecallPanel
              key={recall.id}
              question={recall.question}
              answer={recall.answer}
              onNext={() => {
                onRecallDone(recall.id);
                setRecallId(undefined);
                setSelectedId(undefined);
                // O painel some: o foco vai para o próximo item a fazer ou, se este era o último, para a linha dele.
                focusRow(pending.find((item) => item.id !== recall.id) ?? recall);
              }}
            />
          ) : null}
        </div>
      </details>
    </section>
  );
}
