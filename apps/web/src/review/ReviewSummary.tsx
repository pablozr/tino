import type { Assessment, LearningChanges, ReviewItem } from "@tino/core";
import { useEffect, useRef, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { GradedAnswer } from "../assessment/GradedAnswer.tsx";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { CodeText } from "../ui/CodeText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { reviewMessages } from "./messages.ts";
import styles from "./ReviewSummary.module.css";
import { cardTone } from "./tone.ts";
import { UngradedAnswers } from "./UngradedAnswers.tsx";

const RADIUS = 38;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function goToToday() {
  location.hash = routeHref({ screen: "today" });
}

/**
 * Placar por tipo de cartão, só quando há cartão de texto (card 205): escolha é conferida na hora, texto vai ao avaliador.
 * Ex.: "Escolha: 1 certo de 1 · Texto: 2 ainda sem nota".
 */
export function scoreBreakdown(
  cards: ReviewItem["cards"],
  tones: ReturnType<typeof cardTone>[],
  t = reviewMessages.pt,
): string | null {
  const choice = tones.filter((_, index) => cards[index]?.kind === "selecao");
  const text = tones.filter((_, index) => cards[index]?.kind !== "selecao");
  if (text.length === 0) return null;
  const parts: string[] = [];
  if (choice.length > 0) {
    parts.push(t.summary.breakdown.choice(choice.filter((tone) => tone === "ok").length, choice.length));
  }
  const graded = text.filter((tone) => tone !== "wait" && tone !== "todo").length;
  const pending = text.filter((tone) => tone === "wait").length;
  const unanswered = text.filter((tone) => tone === "todo").length;
  const textParts = [
    graded > 0 ? t.summary.breakdown.graded(graded) : null,
    pending > 0 ? t.summary.breakdown.pending(pending) : null,
    unanswered > 0 ? t.summary.breakdown.unanswered(unanswered) : null,
  ].filter((part) => part !== null);
  parts.push(t.summary.breakdown.text(textParts.join(", ")));
  return parts.join(" · ");
}

/**
 * Resumo do fim da revisão; `assessments` está alinhado por índice com `cards`.
 * `takeFocus`: chegou respondendo o último cartão, então o título recebe o foco no lugar do botão que sumiu.
 */
export function ReviewSummary({
  cards,
  assessments,
  changes = {},
  takeFocus = false,
}: {
  cards: ReviewItem["cards"];
  assessments: (Assessment | undefined)[];
  changes?: LearningChanges;
  takeFocus?: boolean;
}) {
  const t = useMessages(reviewMessages);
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
  const breakdown = scoreBreakdown(cards, tones, t);
  const minutes = Math.max(1, Math.round(assessments.reduce((sum, a) => sum + (a?.elapsedMs ?? 0), 0) / 60000));

  const proofs = [
    [t.summary.firmed, changes.firmed],
    [t.summary.failing, changes.failing],
  ] as const;

  return (
    <>
      <h2 ref={titleRef} tabIndex={-1} className={styles.title}>
        {t.summary.title}
      </h2>
      {proofs.map(([label, change]) =>
        change ? (
          <p key={label} className={styles.proof}>
            <b>{label}</b> <span lang={contentLang(change.prompt)}><CodeText oneLine>{change.prompt}</CodeText></span>
          </p>
        ) : null,
      )}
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
            {/* Card 205: com resposta em correção, a fração enganaria (soaria como erro); mostra só os certos até agora. */}
            {pendingCount > 0 ? (
              <>
                <b>{okCount}</b>
                <small>{okCount === 1 ? t.summary.correctOne : t.summary.correctMany}</small>
              </>
            ) : (
              <>
                <b>{`${okCount}/${cards.length}`}</b>
                <small>{t.summary.correctAll}</small>
              </>
            )}
          </div>
        </div>
        <div className={styles.headline}>
          <div className={styles.stats}>
            <span>{t.summary.cards}</span>
            <span>{t.summary.time}</span>
            <b>{cards.length}</b>
            <b>{minutes} min</b>
          </div>
          {breakdown ? <p className={styles.breakdown}>{breakdown}</p> : null}
        </div>
      </div>

      <div className={styles.list}>
        {cards.map((card, index) => {
          const assessment = assessments[index];
          const tone = tones[index]!;
          const isSelection = card.kind === "selecao";
          const icon = tone === "wait" ? "pending" : tone === "todo" ? "circle" : tone;
          const status = isSelection
            ? tone === "ok"
              ? t.summary.verdict.correct
              : t.summary.verdict.wrong
            : tone === "wait"
              ? t.summary.verdict.pending
              : t.summary.verdict.grade(assessment?.score);
          const color = tone === "wait" ? "var(--text-secondary)" : `var(--${tone})`;
          const detailed = !isSelection && assessment?.status === "corrigida" && assessment.criteria.length > 0;
          // Na revisão misturada, aulas diferentes repetem o id do cartão.
          const key = `${index}-${card.id}`;
          const row = (
            <>
              <Icon name={icon} className={tone === "wait" ? styles.spin : undefined} />
              <span className={styles.prompt}><CodeText oneLine>{card.prompt}</CodeText></span>
              <span className={styles.status} style={{ color }}>
                {tone === "todo" ? "…" : status}
              </span>
            </>
          );
          return (
            <div key={key} className={styles.entry}>
              {detailed ? (
                <button
                  type="button"
                  className={styles.item}
                  aria-expanded={expanded[key] === true}
                  onClick={() => setExpanded((open) => ({ ...open, [key]: !open[key] }))}
                >
                  {row}
                </button>
              ) : (
                <div className={styles.item}>{row}</div>
              )}
              {detailed && expanded[key] ? (
                <div className={styles.detail}>
                  <GradedAnswer text={assessment.answer.text} criteria={assessment.criteria} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {pendingCount > 0 ? <UngradedAnswers count={pendingCount} /> : null}

      <div className={styles.row}>
        <Button variant="primary" aria-keyshortcuts="Enter" onClick={goToToday}>
          {t.screen.backToToday} <Kbd hidden>Enter</Kbd>
        </Button>
      </div>
    </>
  );
}
