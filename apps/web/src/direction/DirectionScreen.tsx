import { useId, useRef, useState } from "react";
import { useBoard } from "../board/useBoard.ts";
import { SavedCard } from "../board/SavedCard.tsx";
import { SaveInterest } from "../board/SaveInterest.tsx";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { arrangeStudies } from "../layout/studies.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { FocusChoices } from "../today/FocusChoices.tsx";
import { localDate } from "../today/format.ts";
import { ProgressAside } from "../today/ProgressAside.tsx";
import { useToday } from "../today/useToday.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { DirectionSection } from "./DirectionSection.tsx";
import styles from "./DirectionScreen.module.css";
import { directionMessages } from "./messages.ts";
import { useDirectionRun, useDirections, useRoutine } from "./useDirections.ts";
import { WeekSection } from "./WeekSection.tsx";

/** O estudo de onde vem a próxima aula, e a troca por outro que já existe. */
function FocusSection() {
  const text = useMessages(directionMessages).focus;
  const courses = useOverview().data?.courses ?? [];
  const course = useToday().today.data?.andamento.course ?? null;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const others = arrangeStudies(courses, null, Infinity).visible.filter((item) => item.id !== course?.id);
  return (
    <section aria-labelledby={id} className={styles.section}>
      <header className={styles.head}>
        <h2 id={id}>{text.title}</h2>
        <Button ref={trigger} variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>{text.change}</Button>
      </header>
      {course ? <p className={styles.current} lang={contentLang(course.title)}>{course.title}</p> : <p className={styles.body}>{text.none}</p>}
      {!open ? null : others.length === 0 ? (
        <p className={styles.body}>{text.others}</p>
      ) : (
        <FocusChoices
          studies={others}
          onChosen={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      )}
    </section>
  );
}

/** O que foi guardado e ainda não virou estudo nem foi descartado. */
function SavedSection() {
  const text = useMessages(directionMessages).saved;
  const { data, isError, refetch } = useBoard();
  const id = useId();
  const cards = data ? [...data.inbox.map((card) => ({ card, inbox: true })), ...data.lanes.flatMap((lane) => lane.columns.saved.map((card) => ({ card, inbox: false })))] : [];
  return (
    <section aria-labelledby={id} className={styles.section}>
      <header className={styles.head}>
        <h2 id={id}>{text.title}</h2>
        <SaveInterest />
      </header>
      {!data ? (
        isError ? <ErrorState message={text.loadError} onRetry={() => void refetch()} /> : <p className={styles.hint}>{text.loading}</p>
      ) : cards.length === 0 ? (
        <p className={styles.body}>{text.empty}</p>
      ) : (
        <div className={styles.saved}>{cards.map(({ card, inbox }) => <SavedCard key={card.id} card={card} inbox={inbox} />)}</div>
      )}
    </section>
  );
}

/** Para onde a pessoa vai: o foco, a direção em teste, a semana e o que falta decidir. */
export function DirectionScreen() {
  const text = useMessages(directionMessages);
  const { data, isError, refetch } = useDirections();
  const routine = useRoutine().data;
  const andamento = useToday().today.data?.andamento;
  const { form, run } = useDirectionRun();
  const [dismissed, setDismissed] = useState(false);
  // Sem rotina legível não há o que propor: o teste segue para Agora.
  const noRoutine = routine !== undefined && routine.issue === null && routine.routine.days.length === 0;
  const started = data?.current?.steps?.course === true && !form && !run;
  const proposal = started && noRoutine && !dismissed;
  return (
    <>
      <TopBar title={text.title} large />
      <div className={styles.screen}>
        {data?.issues.map((issue) => <p key={issue.path} role="alert" className={styles.failure}>{text.brokenFile(issue.path)}</p>)}
        <FocusSection />
        {data ? (
          <DirectionSection data={data} today={localDate(new Date())} routineReady={!proposal} />
        ) : isError ? (
          <ErrorState message={text.loadError} onRetry={() => void refetch()} />
        ) : (
          <p className={styles.hint}>{text.loading}</p>
        )}
        <WeekSection suggested={data?.suggestedDays ?? []} proposal={proposal} onDismiss={() => setDismissed(true)} />
        <SavedSection />
        {andamento ? <ProgressAside andamento={andamento} /> : null}
      </div>
    </>
  );
}
