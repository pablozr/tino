import { type CSSProperties, useState } from "react";
import { EmptyState } from "../ui/EmptyState.tsx";
import { routeHref } from "../app/routes.ts";
import { useLanguage } from "../language/language.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { ProgressAside } from "../today/ProgressAside.tsx";
import { useToday } from "../today/useToday.ts";
import { ErrorState } from "../ui/ErrorState.tsx";
import { columnKeys } from "./BoardColumn.tsx";
import { BoardLane } from "./BoardLane.tsx";
import { InboxLane } from "./InboxLane.tsx";
import { SaveInterest } from "./SaveInterest.tsx";
import styles from "./BoardScreen.module.css";
import { boardMessages } from "./messages.ts";
import { useBoard } from "./useBoard.ts";

const storageKey = "tino.board.grouped";

function readGrouped(): boolean {
  try {
    return localStorage.getItem(storageKey) !== "false";
  } catch {
    return true;
  }
}

export function BoardScreen() {
  const { data, isError, refetch } = useBoard();
  const andamento = useToday().today.data?.andamento;
  const text = boardMessages[useLanguage()];
  const [grouped, setGrouped] = useState(readGrouped);

  function choose(value: boolean) {
    setGrouped(value);
    try {
      localStorage.setItem(storageKey, String(value));
    } catch {
      // sem armazenamento, a escolha vale só nesta aba
    }
  }

  if (!data) {
    return (
      <>
        <TopBar title={text.title} large />
        {isError ? (
          <ErrorState
            className={styles.message}
            message={text.loadError}
            onRetry={() => void refetch()}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <p className={styles.message}>{text.loading}</p>
        )}
      </>
    );
  }

  const savedTotal = data.lanes.reduce((sum, lane) => sum + lane.columns.saved.length, data.inbox.length);

  const empty = savedTotal === 0 && data.lanes.every((lane) => columnKeys.every((key) => lane.columns[key].length === 0));

  // Sem nada guardado, a coluna Guardado sai; o botão Guardar link continua no topo.
  const columns = savedTotal === 0 ? columnKeys.filter((key) => key !== "saved") : columnKeys;

  return (
    <>
      <TopBar title={text.title} large>
        <span className={styles.pending}>
          {text.pending(data.pending)}
        </span>
        {/* Seletor e Guardar link andam juntos: em janela estreita quebram de linha como um bloco só. */}
        <div className={styles.controls}>
          <div className={styles.segmented} role="group" aria-label={text.groupLabel}>
            <button type="button" aria-pressed={grouped} className={styles.option} onClick={() => choose(true)}>
              {text.bySubject}
            </button>
            <button type="button" aria-pressed={!grouped} className={styles.option} onClick={() => choose(false)}>
              {text.noLanes}
            </button>
          </div>
          <SaveInterest />
        </div>
      </TopBar>
      <div className={styles.board} style={{ "--columns": columns.length } as CSSProperties}>
        {/* Só visual: cada coluna de cada faixa já tem o próprio título para o leitor de tela */}
        <div className={styles.heads} aria-hidden="true">
          {columns.map((key) => (
            <span key={key} className={styles.head}>
              {text.columns[key]}
              <span className={styles.count}>{key === "saved" ? savedTotal : data.lanes.reduce((sum, lane) => sum + lane.columns[key].length, 0)}</span>
            </span>
          ))}
        </div>
        {empty ? (
          <EmptyState href={routeHref({ screen: "tutor" })} action={text.emptyAction}>
            {text.emptyText}
          </EmptyState>
        ) : null}
        {empty ? null : grouped ? (
          <>
            <InboxLane cards={data.inbox} />
            {data.lanes.map((lane) => (
              <BoardLane key={lane.courseId} lanes={[lane]} titled columns={columns} />
            ))}
          </>
        ) : (
          <BoardLane lanes={data.lanes} titled={false} columns={columns} inbox={data.inbox} />
        )}
      </div>
      {/* Até a tela Rumo existir, o andamento mora aqui: em Agora, só o que fazer. */}
      {andamento ? (
        <div className={styles.progress}>
          <ProgressAside andamento={andamento} />
        </div>
      ) : null}
    </>
  );
}
