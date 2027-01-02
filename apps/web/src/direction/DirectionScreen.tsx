import { useEffect, useId, useRef, useState } from "react";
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
import { openForm } from "./direction-run.ts";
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
        {others.length > 0 ? <Button ref={trigger} variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>{text.change}</Button> : null}
      </header>
      {course ? <p className={styles.current} lang={contentLang(course.title)}>{course.title}</p> : <p className={styles.body}>{text.none}</p>}
      {!open || others.length === 0 ? null : (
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
export function DirectionScreen({ week = false }: { week?: boolean | undefined }) {
  const text = useMessages(directionMessages);
  const { data, isError, refetch } = useDirections();
  const routineQuery = useRoutine();
  const routine = routineQuery.data;
  const overview = useOverview();
  const board = useBoard();
  const today = useToday().today;
  const andamento = today.data?.andamento;
  const { form, run } = useDirectionRun();
  const [dismissed, setDismissed] = useState(false);
  // Sem rotina legível não há o que propor: o teste segue para Agora.
  const noRoutine = routine !== undefined && routine.issue === null && routine.routine.days.length === 0;
  const started = data?.current?.steps?.course === true && !form && !run;
  // Depois de "Agora não" a semana fica onde estava, fechada.
  const inline = started && noRoutine;
  const unplanned = inline && !dismissed;
  // Com o teste por fechar, ou a direção deixada, a decisão vem primeiro e a semana espera fechada.
  const outcome = data?.current?.chosen?.closed?.outcome ?? "continue";
  const proposal = unplanned && !data?.current?.trialClosing && outcome === "continue";

  // O que a pessoa já criou nunca some. Sem nada disso e sem pesquisa, só a Direção, já perguntando.
  const own = Boolean(
    overview.data?.courses.length || routine?.routine.days.length || routine?.issue || board.data?.inbox.length ||
    board.data?.lanes.some((lane) => lane.columns.saved.length > 0) || andamento?.course || andamento?.plan || andamento?.sessions14,
  );
  const failed = isError || overview.isError || board.isError || routineQuery.isError || today.isError;
  const others = week || own || failed || Boolean(data?.latest || data?.current);
  const bare = !others && Boolean(data && routine && overview.data && board.data && today.data);
  const opened = useRef(false);
  useEffect(() => {
    if (!bare || opened.current || form || run) return;
    opened.current = true;
    openForm(0, false, null, data?.weeklyMinutes ?? null);
  }, [bare, form, run, data]);

  const weekSection = <WeekSection suggested={data?.suggestedDays ?? []} proposal={proposal} startOpen={week} onDismiss={() => setDismissed(true)} />;
  return (
    <>
      <TopBar title={text.title} large />
      <div className={styles.screen}>
        {data?.issues.map((issue) => <p key={issue.path} role="alert" className={styles.failure}>{issue.newer ? text.newerFile(issue.path) : text.brokenFile(issue.path)}</p>)}
        {others && !inline ? <FocusSection /> : null}
        {data ? (
          <DirectionSection data={data} today={localDate(new Date())} routineReady={!unplanned} week={inline ? weekSection : null} />
        ) : isError ? (
          <ErrorState message={text.loadError} onRetry={() => void refetch()} />
        ) : (
          <p className={styles.hint}>{text.loading}</p>
        )}
        {others ? (
          <>
            {inline ? <FocusSection /> : weekSection}
            <SavedSection />
            {andamento ? <ProgressAside andamento={andamento} /> : null}
          </>
        ) : null}
      </div>
    </>
  );
}
