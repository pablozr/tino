import type { DirectionOption, DirectionSource, DirectionView } from "@tino/core";
import { useId } from "react";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import styles from "./DirectionScreen.module.css";
import { fullDate } from "./format.ts";
import { directionMessages } from "./messages.ts";

function Source({ source, effect }: { source: DirectionSource; effect?: string }) {
  const language = useLanguage();
  const text = directionMessages[language].option;
  return (
    <li>
      {effect ? <strong className={styles.label}>{effect}</strong> : null}
      <a href={source.url} target="_blank" rel="noreferrer" lang={contentLang(source.title, source.claim)}>{source.title}</a>
      <span className={styles.hint}>
        {text.kind[source.kind]} · {source.origin} · {source.publishedAt ? fullDate(source.publishedAt, language) : text.noDate}
      </span>
      <span lang={contentLang(source.claim)}>{source.claim}</span>
      {source.bias ? <span className={styles.hint}>{text.bias} <span lang={contentLang(source.bias)}>{source.bias}</span></span> : null}
    </li>
  );
}

function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h4>{title}</h4>
      <ul className={styles.points}>{items.map((item) => <li key={item} lang={contentLang(item)}>{item}</li>)}</ul>
    </div>
  );
}

/** Uma direção: a posição, os dois lados, o teste e as fontes. Sem `action`, só para ler; `folded` recolhe tudo depois do motivo. */
export function DirectionOptionView({ option, strength, action, folded = false }: {
  option: DirectionOption;
  strength: DirectionView["strengths"][string] | undefined;
  action?: { label: string; primary: boolean; onChoose: () => void } | undefined;
  folded?: boolean;
}) {
  const messages = directionMessages[useLanguage()];
  const text = messages.option;
  const id = useId();
  const { experiment } = option;
  const reasons = (
    <>
      <div className={styles.sides}>
        <Points title={text.for} items={option.for} />
        <Points title={text.against} items={option.against} />
        <Points title={text.have} items={option.have} />
        <Points title={text.missing} items={option.missing} />
      </div>
      <div className={styles.trial}>
        <h4>{text.trial(experiment.days)}</h4>
        <p lang={contentLang(experiment.question, experiment.task)}>{experiment.question}</p>
        <p><span lang={contentLang(experiment.task)}>{experiment.task}</span> {text.sessions(experiment.sessions)}</p>
        <p>{text.deliverable} <span lang={contentLang(experiment.deliverable, experiment.task)}>{experiment.deliverable}</span></p>
        <p>{text.goodSign} <span lang={contentLang(experiment.goodSign, experiment.task)}>{experiment.goodSign}</span></p>
      </div>
    </>
  );
  const evidence = (
    <>
      <div>
        <h4>{text.sources}</h4>
        <ul className={styles.sources}>{option.sources.map((source) => <Source key={source.url} source={source} />)}</ul>
      </div>
      <p className={styles.hint}>{text.wouldChange} <span lang={contentLang(option.wouldChange)}>{option.wouldChange}</span></p>
    </>
  );
  return (
    <article aria-labelledby={id} className={styles.option}>
      <header>
        <p className={styles.hint}>{messages.stance[option.stance]}{strength ? ` · ${messages.strength[strength]}` : ""}</p>
        <h3 id={id} className={styles.subtitle} lang={contentLang(option.title, option.whyNow)}>{option.title}</h3>
      </header>
      <p className={styles.body} lang={contentLang(option.whyNow)}>{option.whyNow}</p>
      {folded ? null : reasons}
      {action ? (
        <div className={styles.actions}>
          <Button variant={action.primary ? "primary" : "outline"} aria-describedby={id} onClick={action.onChoose}>{action.label}</Button>
        </div>
      ) : null}
      {folded ? (
        <details className={styles.details}>
          <summary>{text.details}</summary>
          <div className={styles.option}>{reasons}{evidence}</div>
        </details>
      ) : evidence}
    </article>
  );
}

/** As direções de uma pesquisa, menos `except`, e o que dá para ignorar. */
export function DirectionList({ view, except, switching, onChoose }: {
  view: DirectionView;
  except?: string | undefined;
  /** Já há uma direção escolhida: nenhuma destas é o botão de destaque. */
  switching: boolean;
  onChoose: (option: DirectionOption) => void;
}) {
  const text = directionMessages[useLanguage()];
  const options = view.directions.filter((option) => option.id !== except).toSorted((a, b) => Number(b.stance === "now") - Number(a.stance === "now"));
  return (
    <div className={styles.list}>
      {options.map((option) => {
        const strength = view.strengths[option.id];
        const primary = !switching && option.stance === "now";
        const label = switching ? text.option.switch : primary ? text.option.start : text.option.choose;
        return <DirectionOptionView key={option.id} option={option} strength={strength} folded={option.stance !== "now"} action={strength === "watch" ? undefined : { label, primary, onChoose: () => onChoose(option) }} />;
      })}
      {view.ignore.length > 0 ? (
        <div className={styles.option}>
          <h3 className={styles.subtitle}>{text.ignore}</h3>
          <ul className={`${styles.sources} ${styles.ignored}`}>
            {view.ignore.map((item) => (
              <li key={item.url}>
                <a href={item.url} target="_blank" rel="noreferrer" lang={contentLang(item.title, item.why)}>{item.title}</a>
                <span lang={contentLang(item.why)}>{item.why}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Se o que a revisão achou pede para mexer no plano. */
export const changesPlan = (view: DirectionView) => view.changes.some((change) => change.effect !== "none");

export function DirectionChanges({ view }: { view: DirectionView }) {
  const text = directionMessages[useLanguage()].changes;
  const changed = changesPlan(view);
  return (
    <div className={styles.option}>
      <h3 className={styles.subtitle}>{changed ? text.some : text.none}</h3>
      {changed ? null : <p className={styles.body}>{text.noneBody}</p>}
      {view.changes.length > 0 ? (
        <ul className={styles.sources}>{view.changes.map((change) => <Source key={change.url} source={change} effect={text.effect[change.effect]} />)}</ul>
      ) : null}
    </div>
  );
}
