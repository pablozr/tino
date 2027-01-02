import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Routine, RoutineDay } from "@tino/core";
import { routineSchema } from "@tino/core/routine/routine.schema.ts";
import { useEffect, useId, useRef, useState } from "react";
import { parseRoute, routeHref } from "../app/routes.ts";
import { ApiError, putJson } from "../api/client.ts";
import { keysForTopics } from "../api/query-keys.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import styles from "./DirectionScreen.module.css";
import { weekdayName } from "./format.ts";
import { directionMessages } from "./messages.ts";
import { useRoutine } from "./useDirections.ts";

// A semana começa na segunda, como no fechamento da rotina.
const week = [1, 2, 3, 4, 5, 6, 0];
const byWeek = (a: RoutineDay, b: RoutineDay) => week.indexOf(a.weekday) - week.indexOf(b.weekday);

function useSaveRoutine(onSaved: () => void) {
  const queryClient = useQueryClient();
  const reload = () => Promise.all(keysForTopics(["routine"]).map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  return useMutation({
    mutationFn: (body: { routine: Routine; revision: string | null }) => putJson("/api/routine", body),
    // Antes de recarregar: com a rotina nova a semana muda de lugar, e o `onSuccess` do `mutate` se perde com a montagem antiga.
    onSuccess: () => {
      onSaved();
      return reload();
    },
    // O arquivo pode ter mudado por fora: a próxima tentativa parte do que está gravado.
    onError: () => void reload(),
  });
}

type Row = { on: boolean; minutes: string; time: string; cue: string };

function WeekEditor({ routine, days, proposal, pending, onSave, onCancel }: {
  routine: Routine;
  days: RoutineDay[];
  proposal: boolean;
  pending: boolean;
  onSave: (routine: Routine) => void;
  onCancel: () => void;
}) {
  const language = useLanguage();
  const text = directionMessages[language].week;
  const id = useId();
  const [rows, setRows] = useState<Record<number, Row>>(() =>
    Object.fromEntries(week.map((weekday) => {
      const day = days.find((item) => item.weekday === weekday);
      return [weekday, { on: day !== undefined, minutes: String(day?.minutes ?? days[0]?.minutes ?? 30), time: day?.time ?? "", cue: day?.cue ?? "" }];
    })),
  );
  const [chosenSlack, setSlack] = useState<number | null>(routine.days.length > 0 ? routine.slack : null);
  const [invalid, setInvalid] = useState(false);
  const count = week.filter((weekday) => rows[weekday]?.on).length;
  const maxSlack = Math.min(2, Math.max(0, count - 1));
  const slack = Math.min(maxSlack, chosenSlack ?? (count >= 5 ? 2 : 1));
  const change = (weekday: number, row: Row) => {
    setRows({ ...rows, [weekday]: row });
    setInvalid(false);
  };
  return (
    <form
      noValidate
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const picked = week.flatMap((weekday) => {
          const row = rows[weekday];
          return row?.on ? [{ weekday, cue: row.cue.trim() || null, time: row.time || null, minutes: Number(row.minutes) }] : [];
        });
        const next = routineSchema.safeParse({ ...routine, days: picked, slack });
        if (next.success) onSave(next.data);
        else setInvalid(true);
      }}
    >
      {proposal ? <p className={styles.body}>{text.proposal}</p> : null}
      <fieldset className={styles.week}>
        <legend>{text.days}</legend>
        {week.map((weekday) => {
          const row = rows[weekday];
          if (!row) return null;
          const name = weekdayName(weekday, language);
          return (
            <div key={weekday} className={styles.day}>
              <label className={styles.check}>
                <input type="checkbox" checked={row.on} onChange={(event) => change(weekday, { ...row, on: event.target.checked })} />
                {name}
              </label>
              {row.on ? (
                <div className={styles.dayFields}>
                  <label>
                    <span>{text.minutes}</span>
                    <input aria-label={text.of(text.minutes, name)} type="number" min={10} max={90} step={5} value={row.minutes} onChange={(event) => change(weekday, { ...row, minutes: event.target.value })} />
                  </label>
                  <label>
                    <span>{text.time}</span>
                    <input aria-label={text.of(text.time, name)} type="time" value={row.time} onChange={(event) => change(weekday, { ...row, time: event.target.value })} />
                  </label>
                  <label className={styles.cue}>
                    <span>{text.cue}</span>
                    <input aria-label={text.of(text.cue, name)} maxLength={80} placeholder={text.cuePlaceholder} autoComplete="off" value={row.cue} onChange={(event) => change(weekday, { ...row, cue: event.target.value })} />
                  </label>
                </div>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      <div className={styles.slack}>
        <label htmlFor={id}>{text.slack}</label>
        <select id={id} value={slack} onChange={(event) => setSlack(Number(event.target.value))}>
          {Array.from({ length: maxSlack + 1 }, (_, value) => <option key={value}>{value}</option>)}
        </select>
      </div>
      {invalid ? <p role="alert" className={styles.failure}>{text.invalid}</p> : null}
      <div className={styles.actions}>
        <Button type="submit" variant={proposal ? "primary" : "outline"} aria-disabled={pending || undefined}>{pending ? text.saving : proposal ? text.confirm : text.save}</Button>
        <Button onClick={onCancel}>{proposal ? text.notNow : text.cancel}</Button>
      </div>
    </form>
  );
}

/** Os dias de estudo. Com `proposal`, o editor já abre com a sugestão, e confirmar leva a Agora. `startOpen`: veio pelo link de Agora. */
export function WeekSection({ suggested, proposal, startOpen, onDismiss }: { suggested: RoutineDay[]; proposal: boolean; startOpen: boolean; onDismiss: () => void }) {
  const language = useLanguage();
  const text = directionMessages[language].week;
  const { data, isError, refetch } = useRoutine();
  const save = useSaveRoutine(() => {
    // Quem já saiu de Rumo fica onde está.
    if (proposal && parseRoute(location.hash).screen === "direction") location.hash = routeHref({ screen: "today" });
  });
  const [editing, setEditing] = useState(startOpen);
  const title = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const editable = data !== undefined && data.issue === null;
  const open = editable && (editing || proposal);
  useEffect(() => {
    if (startOpen && editable) title.current?.focus();
  }, [startOpen, editable]);

  function close() {
    setEditing(false);
    save.reset();
    title.current?.focus();
  }

  return (
    <section aria-labelledby={id} className={styles.section}>
      <header className={styles.head}>
        <h2 id={id} ref={title} tabIndex={-1}>{text.title}</h2>
        {editable && !open ? <Button variant="outline" onClick={() => setEditing(true)}>{data.routine.days.length > 0 ? text.edit : text.set}</Button> : null}
      </header>
      {!data ? (
        isError ? <ErrorState message={text.loadError} onRetry={() => void refetch()} /> : <p className={styles.hint}>{text.loading}</p>
      ) : data.issue ? (
        <p role="alert" className={styles.failure}>{data.issue.newer ? text.newer : text.broken}</p>
      ) : open ? (
        <WeekEditor
          // Mudou por fora: recomeça do que está gravado, em vez de gravar por cima.
          key={data.revision ?? "new"}
          routine={data.routine}
          days={data.routine.days.length > 0 ? data.routine.days : suggested}
          proposal={proposal}
          pending={save.isPending}
          onSave={(routine) =>
            save.mutate({ routine, revision: data.revision }, {
              onSuccess: () => {
                if (!proposal) close();
              },
            })}
          onCancel={() => {
            if (proposal) onDismiss();
            close();
          }}
        />
      ) : data.routine.days.length === 0 ? (
        <p className={styles.body}>{text.empty}</p>
      ) : (
        <>
          <ul className={styles.rows}>
            {data.routine.days.toSorted(byWeek).map((day) => (
              <li key={day.weekday}>
                <span>{weekdayName(day.weekday, language)}</span>
                <span className={styles.hint}>
                  {text.minutesOf(day.minutes)}{day.time ? ` · ${day.time}` : ""}{day.cue ? <> · <span lang={contentLang(day.cue)}>{day.cue}</span></> : null}
                </span>
              </li>
            ))}
          </ul>
          <p className={styles.hint}>{text.slackOf(data.routine.slack)}</p>
        </>
      )}
      {save.isError ? <p role="alert" className={styles.failure}>{save.error instanceof ApiError && save.error.code ? save.error.message : text.saveError}</p> : null}
    </section>
  );
}
