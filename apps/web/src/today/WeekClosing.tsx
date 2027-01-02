import type { CloseWeekRequest, WeekChange, WeekClosing as Closing } from "@tino/core";
import { routineResponseSchema } from "@tino/core/api/response.schema.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { ApiError, postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { CodeText } from "../ui/CodeText.tsx";
import { todayMessages } from "./messages.ts";
import styles from "./TodayScreen.module.css";

/** Os dias na ordem da semana que começa na segunda; 0 é domingo. */
const weekOrder = [1, 2, 3, 4, 5, 6, 0];

/** A semana passada em fatos, uma vez por semana. Qualquer resposta fecha a semana, e o bloco some na releitura. */
export function WeekClosing({ closing }: { closing: Closing }) {
  const text = todayMessages[useLanguage()].lastWeek;
  const queryClient = useQueryClient();
  const reload = () => queryClient.invalidateQueries({ queryKey: queryKeys.today });
  const close = useMutation({
    mutationFn: (change: WeekChange) => {
      const body: CloseWeekRequest = { week: closing.week, revision: closing.revision, change };
      return postForJson("/api/routine/close-week", body, routineResponseSchema);
    },
    onSuccess: reload,
    // Na recusa, o motivo aparece já, e a releitura traz a rotina que está no arquivo.
    onError: () => void reload(),
  });
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);
  const titleId = useId();
  const { drop } = closing;
  const disabled = close.isPending || undefined;

  function answer(change: WeekChange) {
    if (!close.isPending) close.mutate(change);
  }

  return (
    <section aria-labelledby={titleId} className={styles.week}>
      <h2 id={titleId}>{text.title}</h2>
      <p>{text.summary(closing)}</p>
      {closing.firmed ? (
        <p>
          <b>{text.firmed}</b> <span lang={contentLang(closing.firmed.prompt)}><CodeText oneLine>{closing.firmed.prompt}</CodeText></span>
        </p>
      ) : null}
      {closing.failing ? (
        <p>
          <b>{text.failing}</b> <span lang={contentLang(closing.failing.prompt)}><CodeText oneLine>{closing.failing.prompt}</CodeText></span>{" "}
          <a href={routeHref({ screen: "lesson", ...closing.failing.lessonRef })}>{text.reviewFailing}</a>
        </p>
      ) : null}
      {editing ? (
        // Rotina nova, marcas novas: salvar as antigas com a `revision` nova apagaria o dia que entrou.
        <DaysEditor key={closing.revision} initial={closing.weekdays} pending={close.isPending} onSave={(weekdays) => answer({ action: "edit", weekdays })} onCancel={() => setEditing(false)} />
      ) : (
        <>
          {drop !== null ? <p>{text.proposal(drop)}</p> : null}
          <div className={styles.actions}>
            <Button variant="outline" aria-disabled={disabled} onClick={() => answer({ action: "keep" })}>{text.keep}</Button>
            {drop !== null ? (
              <Button variant="outline" aria-disabled={disabled} onClick={() => answer({ action: "remove", weekday: drop })}>{text.remove(drop)}</Button>
            ) : null}
            <Button ref={editButton} aria-disabled={disabled} onClick={() => { if (!close.isPending) setEditing(true); }}>{text.edit}</Button>
          </div>
        </>
      )}
      {close.isError ? (
        <p role="alert" className={styles.failure}>
          {close.error instanceof ApiError && close.error.code ? close.error.message : text.error}
        </p>
      ) : null}
    </section>
  );
}

function DaysEditor({ initial, pending, onSave, onCancel }: { initial: number[]; pending: boolean; onSave: (weekdays: number[]) => void; onCancel: () => void }) {
  const messages = todayMessages[useLanguage()];
  const text = messages.lastWeek;
  const [chosen, setChosen] = useState(initial);
  const first = useRef<HTMLInputElement>(null);
  const hintId = useId();
  useEffect(() => first.current?.focus(), []);
  const none = chosen.length === 0;

  function save(event: FormEvent) {
    event.preventDefault();
    if (!none && !pending) onSave(weekOrder.filter((weekday) => chosen.includes(weekday)));
  }

  return (
    <form onSubmit={save} className={styles.daysForm}>
      <fieldset aria-describedby={hintId} className={styles.days}>
        <legend>{text.days}</legend>
        {weekOrder.map((weekday, index) => (
          <label key={weekday}>
            <input
              ref={index === 0 ? first : undefined}
              type="checkbox"
              checked={chosen.includes(weekday)}
              onChange={(event) => setChosen(event.target.checked ? [...chosen, weekday] : chosen.filter((day) => day !== weekday))}
            />
            {text.weekdays[weekday]}
          </label>
        ))}
      </fieldset>
      <p id={hintId} role="status" className={styles.hint}>{none ? text.noDays : text.newDays}</p>
      <div className={styles.actions}>
        <Button type="submit" variant="outline" aria-disabled={none || pending || undefined}>{text.save}</Button>
        <Button onClick={onCancel}>{messages.cancel}</Button>
      </div>
    </form>
  );
}
