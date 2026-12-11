import type { SessionItem } from "@tino/core";
import { useState } from "react";
import { routeHref } from "../app/routes.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { Button } from "../ui/Button.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { formatLongDate, sessionTitle } from "./format.ts";
import { ProgressAside } from "./ProgressAside.tsx";
import { RecallPanel } from "./RecallPanel.tsx";
import { SessionList } from "./SessionList.tsx";
import styles from "./TodayScreen.module.css";
import { useToday } from "./useToday.ts";

function goToTutor() {
  location.hash = routeHref({ screen: "tutor" });
}

export function TodayScreen() {
  const { today, setStatus } = useToday();
  const [selectedId, setSelectedId] = useState<string>();
  const [recallId, setRecallId] = useState<string>();

  const data = today.data;
  const session = data?.session ?? null;
  const items = session?.items ?? [];
  const current = items.find((item) => item.status === "pending");
  const selected = items.find((item) => item.id === (selectedId ?? current?.id));
  const recall = items.find((item) => item.id === recallId);

  function open(item: SessionItem) {
    if (item.kind === "lesson") {
      location.hash = routeHref({ screen: "lesson", ...item.lessonRef, from: "today" });
    } else if (item.kind === "recall") {
      setRecallId(item.id);
    } else if (item.kind === "review") {
      location.hash = routeHref({ screen: "review", ...item.lessonRef });
    }
  }

  function move(step: number) {
    const index = items.findIndex((item) => item.id === selected?.id);
    const next = items[Math.min(items.length - 1, Math.max(0, index + step))];
    if (next) setSelectedId(next.id);
  }

  useHotkey(["ArrowDown", "j"], (event) => {
    event.preventDefault();
    move(1);
  });
  useHotkey(["ArrowUp", "k"], (event) => {
    event.preventDefault();
    move(-1);
  });
  useHotkey(["Enter"], () => {
    if (selected) open(selected);
  });

  const emptyMessage = data?.needsInterview
    ? "O orientador ainda não te conhece."
    : "Nenhuma aula escrita ainda. Diga ao orientador o que quer estudar.";

  return (
    <>
      <TopBar title="Hoje">{formatLongDate(new Date())}</TopBar>
      <div className={styles.frame}>
        <div className={styles.body}>
          <div className={styles.main}>
            {today.isError ? <p className={styles.secondary}>Não foi possível carregar a sessão de hoje.</p> : null}
            {data && (data.needsInterview || items.length === 0) ? (
              <section aria-label="Sessão de hoje" className={styles.empty}>
                <p className={styles.secondary}>{emptyMessage}</p>
                <div>
                  <Button variant="primary" onClick={goToTutor}>
                    Começar a conversa
                  </Button>
                </div>
              </section>
            ) : null}
            {session && !data?.needsInterview && items.length > 0 ? (
              <section aria-label="Sessão de hoje" className={styles.session}>
                <div className={styles.heading}>
                  <h1 className={styles.title}>{sessionTitle(items.reduce((sum, item) => sum + item.minutes, 0))}</h1>
                  <p className={styles.rationale}>{session.rationale}</p>
                  {session.notice ? <p className={styles.notice}>{session.notice}</p> : null}
                  {session.generation.state === "running" ? (
                    <p className={styles.notice}>O orientador está ajustando esta sessão</p>
                  ) : null}
                </div>
                <SessionList
                  items={items}
                  selectedId={selected?.id}
                  currentId={current?.id}
                  onSelect={setSelectedId}
                  onOpen={open}
                />
                {recall?.kind === "recall" ? (
                  <RecallPanel
                    key={recall.id}
                    question={recall.question}
                    answer={recall.answer}
                    onNext={() => {
                      setStatus.mutate({ id: recall.id, status: "done" });
                      setRecallId(undefined);
                      setSelectedId(undefined);
                    }}
                  />
                ) : null}
                <div className={styles.actions}>
                  {current ? (
                    <Button variant="primary" onClick={() => open(current)}>
                      Começar <Kbd>Enter</Kbd>
                    </Button>
                  ) : null}
                  <a href={routeHref({ screen: "tutor", ask: "ordem" })} className={styles.link}>
                    Por que essa ordem?
                  </a>
                </div>
              </section>
            ) : null}
          </div>
          {data ? <ProgressAside andamento={data.andamento} /> : null}
        </div>
      </div>
    </>
  );
}
