import { type ReactNode, useReducer } from "react";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { useOverview } from "../layout/useOverview.ts";
import styles from "../today/TodayScreen.module.css";
import { localDate } from "../today/format.ts";
import { useToday } from "../today/useToday.ts";
import { Button } from "../ui/Button.tsx";
import { dismissRequest, isDismissed } from "./dismissed-request.ts";
import { directionMessages } from "./messages.ts";
import { useDirectionRun, useDirections, useRoutine } from "./useDirections.ts";

type Route = Parameters<typeof routeHref>[0];

const REQUEST_LENGTH = 80;

/** Em uma linha só: um pedido longo ou com parágrafos viraria um bloco em Agora. */
function shortRequest(text: string): string {
  const line = text.replace(/\s+/g, " ");
  return line.length > REQUEST_LENGTH ? `${line.slice(0, REQUEST_LENGTH).trimEnd()}…` : line;
}

function Line({ children, to, action }: { children?: ReactNode; to: Route; action: string }) {
  return <p className={styles.secondary}>{children}{children ? " " : null}<a className={styles.whyLink} href={routeHref(to)}>{action}</a></p>;
}

/** No máximo uma linha em Agora com o que ficou aberto, do mais perto de terminar ao que pode esperar. */
export function TodayDirectionLine({ onDismiss }: {
  /** O botão usado some junto com a linha: quem mostra a tela decide para onde vai o foco. */
  onDismiss?: () => void;
}) {
  const { today: text, choice } = useMessages(directionMessages);
  const { run, interrupted } = useDirectionRun();
  const directions = useDirections().data;
  const routine = useRoutine().data;
  const request = useToday().today.data?.openRequest;
  const courses = useOverview().data?.courses ?? [];
  const [, rereadDismissed] = useReducer((count: number) => count + 1, 0);
  const rumo: Route = { screen: "direction" };

  if (run?.kind === "research" && run.state === "running") return <Line to={rumo} action={text.researching} />;
  if (interrupted || run?.kind === "research") return <Line to={rumo} action={text.resume}>{text.stopped}</Line>;
  if (run?.kind === "choose" && run.state === "running") return <Line to={rumo} action={choice.running(run.title)} />;
  if (run?.kind === "choose") return <Line to={rumo} action={text.resume}>{text.halfway}</Line>;
  if (directions?.latest) {
    const { latest, current } = directions;
    const decided = current?.chosen?.closed?.outcome ?? "continue";
    // Quem decidiu ajustar e já pesquisou de novo tem direções novas para escolher.
    if (!current || (decided !== "continue" && latest.name !== current.name)) return <Line to={rumo} action={text.choose}>{text.ready}</Line>;
    if (decided === "continue" && current.steps?.course === false) return <Line to={rumo} action={text.resume}>{text.halfway}</Line>;
    if (decided !== "continue") return <Line to={rumo} action={text.goOn}>{text.decided[decided]}</Line>;
  }
  if (request && !isDismissed(request)) {
    const line = shortRequest(request.text);
    return (
      <p className={styles.secondary}>
        {text.request} “<span lang={contentLang(line)}>{line}</span>”.{" "}
        {/* A conversa de hoje abre onde parou; a de outro dia não, e o pedido volta para a caixa de mensagem. */}
        <a className={styles.whyLink} href={routeHref({ screen: "tutor", ...(request.date === localDate(new Date()) ? {} : { draft: request.text }) })}>{text.resume}</a>{" "}
        <Button onClick={() => { dismissRequest(request); rereadDismissed(); onDismiss?.(); }}>{text.dismiss}</Button>
      </p>
    );
  }
  // Com o teste por fechar, a própria tela já pede uma decisão: a semana espera por ela.
  const noRoutine = routine !== undefined && routine.issue === null && routine.routine.days.length === 0 && !directions?.current?.trialClosing;
  return noRoutine && courses.some((course) => course.done > 0) ? <Line to={{ screen: "direction", week: true }} action={text.routine} /> : null;
}
