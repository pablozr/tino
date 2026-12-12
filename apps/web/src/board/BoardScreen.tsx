import { useState } from "react";
import { EmptyState } from "../ui/EmptyState.tsx";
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

  const savedTotal = data.lanes.reduce((sum, lane) => sum + lane.columns.saved.length, data.inbox.length);

  const empty = savedTotal === 0 && data.lanes.every((lane) => columnKeys.every((key) => lane.columns[key].length === 0));

  return (
    <>
      <TopBar title="Quadro">
        <span className={styles.pending}>
          {data.pending} {data.pending === 1 ? "pendente" : "pendentes"} · mantido pelo orientador
        </span>
        {/* Seletor e Guardar link andam juntos: em janela estreita quebram de linha como um bloco só. */}
        <div className={styles.controls}>
          <div className={styles.segmented} role="group" aria-label="Agrupar">
            <button type="button" aria-pressed={grouped} className={styles.option} onClick={() => choose(true)}>
              Assunto
            </button>
            <button type="button" aria-pressed={!grouped} className={styles.option} onClick={() => choose(false)}>
              Sem faixas
            </button>
          </div>
          <SaveInterest />
        </div>
      </TopBar>
      <div className={styles.board}>
        {/* Só visual: cada coluna de cada faixa já tem o próprio título para o leitor de tela */}
        <div className={styles.heads} aria-hidden="true">
          {columnKeys.map((key) => (
            <span key={key} className={styles.head}>
              {columnLabels[key]}
              <span className={styles.count}>{key === "saved" ? savedTotal : data.lanes.reduce((sum, lane) => sum + lane.columns[key].length, 0)}</span>
            </span>
          ))}
        </div>
        {empty ? (
          <EmptyState href={routeHref({ screen: "tutor" })} action="Planejar um estudo">
            O quadro reúne aulas e assuntos guardados. Ainda não há cartões. Crie um estudo ou use Guardar link para salvar uma ideia.
          </EmptyState>
        ) : savedTotal === 0 ? (
          <div className={styles.emptySaved}>
            <p className={styles.emptySavedText}>Nada guardado. Use Guardar link (G) para guardar um link ou assunto.</p>
          </div>
        ) : null}
        {empty ? null : grouped ? (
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
