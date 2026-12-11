import { useState } from "react";
import { routeHref } from "../app/routes.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { columnKeys, columnLabels } from "./BoardColumn.tsx";
import { BoardLane } from "./BoardLane.tsx";
import { InboxLane } from "./InboxLane.tsx";
import { SaveInterest } from "./SaveInterest.tsx";
import styles from "./BoardScreen.module.css";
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
        <TopBar title="Quadro" />
        {isError ? (
          <ErrorState
            className={styles.message}
            message="Não foi possível abrir o quadro."
            onRetry={() => void refetch()}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <p className={styles.message}>Abrindo o quadro…</p>
        )}
      </>
    );
  }

  return (
    <>
      <TopBar title="Quadro">
        <span className={styles.pending}>
          {data.pending} {data.pending === 1 ? "pendente" : "pendentes"} · mantido pelo orientador
        </span>
        <div className={styles.segmented} role="group" aria-label="Agrupar">
          <button type="button" aria-pressed={grouped} className={styles.option} onClick={() => choose(true)}>
            Assunto
          </button>
          <button type="button" aria-pressed={!grouped} className={styles.option} onClick={() => choose(false)}>
            Sem faixas
          </button>
        </div>
        <SaveInterest />
      </TopBar>
      <div className={styles.board}>
        {/* Só visual: cada coluna de cada faixa já tem o próprio título para o leitor de tela */}
        <div className={styles.heads} aria-hidden="true">
          {columnKeys.map((key) => (
            <span key={key} className={styles.head}>
              {columnLabels[key]}
              <span className={styles.count}>{data.lanes.reduce((sum, lane) => sum + lane.columns[key].length, key === "saved" ? data.inbox.length : 0)}</span>
            </span>
          ))}
        </div>
        {grouped ? (
          <>
            <InboxLane cards={data.inbox} />
            {data.lanes.map((lane) => (
              <BoardLane key={lane.courseId} lanes={[lane]} titled />
            ))}
          </>
        ) : (
          <BoardLane lanes={data.lanes} titled={false} inbox={data.inbox} />
        )}
      </div>
    </>
  );
}
