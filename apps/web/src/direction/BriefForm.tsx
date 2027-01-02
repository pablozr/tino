import type { DirectionBrief, DirectionView } from "@tino/core";
import { directionBriefSchema } from "@tino/core/direction/direction.schema.ts";
import { useId, useRef, useState } from "react";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { takeFocus } from "../ui/focus.ts";
import { Markdown } from "../ui/Markdown.tsx";
import { closeForm, type getDirectionRun, updateForm } from "./direction-run.ts";
import styles from "./DirectionScreen.module.css";
import { fullDate, hoursAndMinutes, parseMinutes } from "./format.ts";
import { directionMessages } from "./messages.ts";

type BriefDraft = NonNullable<ReturnType<typeof getDirectionRun>["form"]>["draft"];
type Field = keyof BriefDraft;
const questions: Field[] = ["work", "goal", "weighs", "weeklyMinutes"];
const maxLength: Partial<Record<Field, number>> = { work: 600, goal: 400, weighs: 400, region: 80, clue: 3000 };

function toBrief(draft: BriefDraft) {
  return { ...draft, weeklyMinutes: parseMinutes(draft.weeklyMinutes), region: draft.region.trim() || null, clue: draft.clue.trim() || null };
}

/** O problema de cada campo, pelo mesmo schema que o servidor usa. */
function problems(draft: BriefDraft): Partial<Record<Field, "empty" | "minutes" | "email" | "long">> {
  const found: ReturnType<typeof problems> = {};
  for (const { path, code } of directionBriefSchema.safeParse(toBrief(draft)).error?.issues ?? []) {
    const field = path[0] as Field;
    found[field] ??= field === "weeklyMinutes" ? "minutes" : code === "custom" ? "email" : code === "too_big" ? "long" : "empty";
  }
  return found;
}

/** `compact`: na conferência, sem repetir a explicação que a pergunta já deu. */
function BriefField({ name, draft, error, focused = false, compact = false }: { name: Field; draft: BriefDraft; error: string | undefined; focused?: boolean; compact?: boolean }) {
  const language = useLanguage();
  const text = directionMessages[language].fields[name];
  const id = useId();
  const minutes = name === "weeklyMinutes" && !problems(draft)[name] ? parseMinutes(draft[name]) : null;
  const field = {
    id,
    name,
    value: draft[name],
    maxLength: maxLength[name],
    "aria-invalid": error ? true : undefined,
    "aria-describedby": [error ? `${id}-error` : "", compact ? "" : `${id}-hint`].join(" ").trim() || undefined,
    onChange: (event: { target: { value: string } }) => updateForm({ [name]: event.target.value }),
    ref: focused ? takeFocus : undefined,
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{text.label}</label>
      {name === "weeklyMinutes" || name === "region" ? (
        <input {...field} autoComplete="off" className={name === "weeklyMinutes" ? styles.short : undefined} />
      ) : (
        <textarea {...field} rows={compact ? 2 : name === "clue" ? 4 : 3} />
      )}
      {name === "weeklyMinutes" ? <p role="status" className={styles.hint}>{minutes === null ? null : directionMessages[language].understood(hoursAndMinutes(minutes))}</p> : null}
      {compact ? null : <p id={`${id}-hint`} className={styles.hint}>{text.hint}</p>}
      {error ? <p id={`${id}-error`} role="alert" className={styles.failure}>{error}</p> : null}
    </div>
  );
}

/** Uma pergunta por vez. O perfil aparece ao lado, para não pedir de novo o que ele já diz. */
export function BriefQuestion({ step, draft, profile }: { step: number; draft: BriefDraft; profile: string | null }) {
  const text = directionMessages[useLanguage()];
  const [checked, setChecked] = useState(false);
  const name = questions[step] ?? "work";
  const problem = problems(draft)[name];
  return (
    <form
      noValidate
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (!problem) return updateForm({}, step + 1);
        setChecked(true);
        event.currentTarget.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
      }}
    >
      <p className={styles.hint}>{text.questions.step(step + 1, questions.length)}</p>
      <BriefField name={name} draft={draft} error={checked && problem ? text.errors[problem] : undefined} focused />
      {profile ? (
        <details open={step === 0} className={styles.details}>
          <summary>{text.questions.profile}</summary>
          <p className={styles.hint}>{text.questions.profileHint}</p>
          <div className={styles.profile} lang={contentLang(profile)}><Markdown>{profile}</Markdown></div>
        </details>
      ) : null}
      <div className={styles.actions}>
        <Button type="submit" variant="primary">{text.questions.next}</Button>
        <Button onClick={() => (step === 0 ? closeForm() : updateForm({}, step - 1))}>{step === 0 ? text.questions.cancel : text.questions.back}</Button>
      </div>
    </form>
  );
}

/** Tudo o que vai do rumo anterior numa revisão, para a pessoa ver antes de confirmar. */
function PreviousSummary({ previous }: { previous: DirectionView }) {
  const language = useLanguage();
  const text = directionMessages[language];
  const chosen = previous.directions.find((direction) => direction.id === previous.chosen?.directionId);
  const urls = [...new Set(previous.directions.flatMap((direction) => direction.sources.map((source) => source.url)))];
  return (
    <details open className={styles.details}>
      <summary>{text.consent.previous}</summary>
      <ul className={styles.points}>
        <li>{text.consent.previousDate(fullDate(previous.date, language))}</li>
        {previous.directions.map((direction) => (
          <li key={direction.id}>
            {text.stance[direction.stance]}: <span lang={contentLang(direction.title, direction.whyNow)}>{direction.title}. {direction.whyNow}</span>{" "}
            {text.option.wouldChange} <span lang={contentLang(direction.wouldChange, direction.whyNow)}>{direction.wouldChange}</span>
          </li>
        ))}
        {chosen ? <li>{text.consent.previousChosen(chosen.title)}</li> : null}
        <li>
          {text.consent.previousSources}
          <ul className={styles.points}>{urls.map((url) => <li key={url}>{url}</li>)}</ul>
        </li>
      </ul>
    </details>
  );
}

/** O texto exato que sai do computador, editável; nada sai antes do clique em Pesquisar. */
export function BriefConsent({ draft, previous, interrupted, onConfirm }: { draft: BriefDraft; previous: DirectionView | null; interrupted: boolean; onConfirm: (brief: DirectionBrief) => void }) {
  const text = directionMessages[useLanguage()];
  const [checked, setChecked] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const found = problems(draft);
  const fields: Field[] = [...questions, "region", "clue"];
  return (
    <form
      ref={form}
      noValidate
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const brief = directionBriefSchema.safeParse(toBrief(draft));
        if (brief.success) return onConfirm(brief.data);
        setChecked(true);
        form.current?.querySelector<HTMLElement>(`[name="${fields.find((name) => found[name])}"]`)?.focus();
      }}
    >
      {interrupted ? <p role="alert" className={styles.failure}>{text.consent.interrupted}</p> : null}
      <h3 ref={takeFocus} tabIndex={-1} className={styles.subtitle}>{text.consent.title}</h3>
      <p className={styles.body}>{text.consent.body}</p>
      {fields.map((name) => {
        const problem = found[name];
        return <BriefField key={name} name={name} draft={draft} error={checked && problem ? text.errors[problem] : undefined} compact={questions.includes(name)} />;
      })}
      {previous ? <PreviousSummary previous={previous} /> : null}
      <p className={styles.body}>{text.consent.cost}</p>
      <div className={styles.actions}>
        <Button type="submit" variant="primary">{interrupted ? text.consent.again : text.consent.start}</Button>
        <Button onClick={closeForm}>{text.questions.cancel}</Button>
      </div>
    </form>
  );
}
