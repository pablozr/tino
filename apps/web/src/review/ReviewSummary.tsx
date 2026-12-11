import type { Assessment, ReviewItem } from "@tino/core";
import { useEffect, useRef, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { GradedAnswer } from "../assessment/GradedAnswer.tsx";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./ReviewSummary.module.css";
import { cardTone } from "./tone.ts";

const RADIUS = 38;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function goToToday() {
  location.hash = routeHref({ screen: "today" });
}

/**
 * Resumo do fim da revisão; `assessments` está alinhado por índice com `cards`.
 * `takeFocus`: chegou respondendo o último cartão, então o título recebe o foco no lugar do botão que sumiu.
 */
export function ReviewSummary({
  cards,
  assessments,
  takeFocus = false,
}: {
  cards: ReviewItem["cards"];
  assessments: (Assessment | undefined)[];
  takeFocus?: boolean;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takeFocus) titleRef.current?.focus();
    // Só ao montar.
  }, []);
  useHotkey(["Enter"], goToToday);

  const tones = assessments.map(cardTone);
  const okCount = tones.filter((tone) => tone === "ok").length;
  const pendingCount = tones.filter((tone) => tone === "wait").length;
  const okArc = (okCount / cards.length) * CIRCUMFERENCE;
  const pendingArc = (pendingCount / cards.length) * CIRCUMFERENCE;
  const selectionIndexes = cards.flatMap((card, index) => (card.kind === "selecao" ? [index] : []));
  const selectionOk = selectionIndexes.filter((index) => tones[index] === "ok").length;
  const minutes = Math.max(1, Math.round(assessments.reduce((sum, a) => sum + (a?.elapsedMs ?? 0), 0) / 60000));

  return (
    <>
      <div className={styles.top}>
        <div className={styles.ring}>
          <svg width="88" height="88" viewBox="0 0 88 88" aria-hidden="true">
            <circle cx="44" cy="44" r={RADIUS} fill="none" stroke="var(--border)" strokeWidth="5" />
            <circle
              cx="44"
              cy="44"
              r={RADIUS}
              fill="none"
              stroke="var(--ok)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={`${okArc} ${CIRCUMFERENCE}`}
              transform="rotate(-90 44 44)"
            />
            <circle
              cx="44"
              cy="44"
              r={RADIUS}
              fill="none"
              stroke="var(--progress-mid)"
              strokeWidth="5"
              strokeDasharray={`${pendingArc} ${CIRCUMFERENCE}`}
              strokeDashoffset={-okArc}
              transform="rotate(-90 44 44)"
            />
          </svg>
          <div>
            {selectionIndexes.length > 0 ? (
              <>
                <b>{`${selectionOk}/${selectionIndexes.length}`}</b>
                <small>na seleção</small>
              </>
            ) : (
              <>
                <b>{`${okCount}/${cards.length}`}</b>
                <small>certos</small>
              </>
            )}
          </div>
        </div>
        <div className={styles.headline}>
          <h2 ref={titleRef} tabIndex={-1} className={styles.title}>
            Revisão concluída
          </h2>
          <div className={styles.stats}>
            <span>Cartões</span>
            <span>Tempo</span>
            <b>{cards.length}</b>
            <b>{minutes} min</b>
          </div>
        </div>
      </div>

      <div className={styles.list}>
        {cards.map((card, index) => {
          const assessment = assessments[index];
          const tone = tones[index]!;
          const isSelection = card.kind === "selecao";
          const icon = tone === "wait" ? "pending" : tone === "todo" ? "circle" : tone;
          const status = isSelection ? (tone === "ok" ? "Certa" : "Errada") : tone === "wait" ? "Correção pendente" : `Nota ${assessment?.score}`;
          const color = tone === "wait" ? "var(--text-secondary)" : `var(--${tone})`;
          const detailed = !isSelection && assessment?.status === "corrigida" && assessment.criteria.length > 0;
          const row = (
            <>
              <Icon name={icon} className={tone === "wait" ? styles.spin : undefined} />
              <span className={styles.prompt}>{card.prompt}</span>
              <span className={styles.status} style={{ color }}>
                {tone === "todo" ? "…" : status}
              </span>
            </>
          );
          return (
            <div key={card.id} className={styles.entry}>
              {detailed ? (
                <button
                  type="button"
                  className={styles.item}
                  aria-expanded={expanded[card.id] === true}
                  onClick={() => setExpanded((open) => ({ ...open, [card.id]: !open[card.id] }))}
                >
                  {row}
                </button>
              ) : (
                <div className={styles.item}>{row}</div>
              )}
              {detailed && expanded[card.id] ? (
                <div className={styles.detail}>
                  <GradedAnswer text={assessment.answer.text} criteria={assessment.criteria} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {pendingCount > 0 ? (
        <div className={styles.banner}>
          <Icon name="clock" />
          {`${pendingCount} ${pendingCount === 1 ? "resposta de texto está" : "respostas de texto estão"} com o avaliador. A nota aparece aqui; você pode sair e ver depois no Hoje.`}
        </div>
      ) : null}

      <div className={styles.row}>
        <Button variant="primary" aria-keyshortcuts="Enter" onClick={goToToday}>
          Voltar ao Hoje <Kbd hidden>Enter</Kbd>
        </Button>
      </div>
    </>
  );
}
