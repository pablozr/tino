import type { ReviewItem, TrailNode, TrailUnit } from "@tino/core";
import { useState } from "react";
import { EmptyState } from "../ui/EmptyState.tsx";
import { routeHref } from "../app/routes.ts";
import { useOverview } from "../layout/useOverview.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { Button } from "../ui/Button.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { useToday } from "../today/useToday.ts";
import { CalibrationBlock } from "./CalibrationBlock.tsx";
import { MistakesBlock } from "./MistakesBlock.tsx";
import { TrailMap } from "./TrailMap.tsx";
import styles from "./TrailScreen.module.css";
import { useCalibration } from "./useCalibration.ts";
import { useMistakes } from "./useMistakes.ts";
import { useBuildTrail, useTrail } from "./useTrail.ts";

export function TrailScreen({ courseId }: { courseId: string }) {
  const trail = useTrail(courseId);
  const overview = useOverview().data;
  const build = useBuildTrail(courseId);
  const mistakes = useMistakes(courseId);
  const calibration = useCalibration(courseId);
  const { today } = useToday();
  const [locked, setLocked] = useState<TrailNode>();
  const data = trail.data;
  const back = (
    <a href={routeHref({ screen: "study", courseId })} className={styles.back}>
      Voltar ao estudo
    </a>
  );

  if (!data) {
    return (
      <>
        <TopBar title="Trilha" />
        {trail.isError && overview && !overview.courses.some((course) => course.id === courseId) ? (
          <div className={styles.empty}>
            <EmptyState href={routeHref({ screen: "today" })} action="Voltar ao Hoje">
              A trilha mostra os conceitos de um estudo. Este estudo não foi encontrado.
            </EmptyState>
          </div>
        ) : trail.isError ? (
          <ErrorState
            className={styles.message}
            message="Não foi possível abrir a trilha."
            onRetry={() => void trail.refetch()}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <div className={styles.scroll}>
            <div className={styles.content}>
              <p role="status" className={styles.secondary}>Abrindo a trilha…</p>
            </div>
          </div>
        )}
      </>
    );
  }

  const reviewItems = (today.data?.session?.items ?? []).filter((item): item is ReviewItem => item.kind === "review");

  function hrefFor(node: TrailNode, unit: TrailUnit): string | null {
    if (node.state === "trancado") return null;
    if (node.state === "fragil") {
      const pending = reviewItems.some(
        (item) =>
          item.lessonRef.courseId === courseId &&
          item.lessonRef.lessonId === unit.lessonId &&
          item.cards.some((card) => card.status === "pending"),
      );
      if (pending) return routeHref({ screen: "review", courseId, lessonId: unit.lessonId });
    }
    return unit.written
      ? routeHref({ screen: "lesson", courseId, lessonId: unit.lessonId })
      : routeHref({ screen: "study", courseId, lesson: unit.lessonId });
  }

  const missing = locked
    ? locked.requires
        .map((id) => data.units.flatMap((unit) => unit.nodes).find((node) => node.id === id))
        .filter((node): node is TrailNode => node !== undefined && node.state !== "firme" && node.state !== "andamento")
        .map((node) => node.label)
    : [];

  const buildButton = (variant: "primary" | "outline", label: string) => (
    <Button variant={variant} onClick={() => build.mutate()}>
      {label}
    </Button>
  );

  return (
    <>
      <TopBar title={data.title}>{back}</TopBar>
      <div className={styles.scroll}>
        {data.mapped === "none" ? (
          <section aria-label="Mapa do estudo" className={styles.empty}>
            <p className={styles.secondary}>
              Este estudo ainda não tem mapa de conceitos. O orientador pode montar um a partir do plano e das aulas.
            </p>
            {build.isPending ? (
              <p className={styles.secondary}>Montando o mapa. Isso leva de 30 segundos a 2 minutos.</p>
            ) : (
              <div className={styles.actions}>
                {build.isError ? <p className={styles.secondary}>Não foi possível montar o mapa.</p> : null}
                {buildButton("primary", build.isError ? "Tentar de novo" : "Montar o mapa")}
              </div>
            )}
          </section>
        ) : (
          <div className={styles.content}>
            {data.mapped === "partial" ? (
              <section aria-label="Mapa incompleto">
                <p className={styles.secondary}>Algumas aulas ainda estão fora do mapa.</p>
                {build.isPending ? (
                  <p className={styles.secondary}>Montando o mapa. Isso leva de 30 segundos a 2 minutos.</p>
                ) : (
                  <div className={styles.actions}>
                    {build.isError ? <p className={styles.secondary}>Não foi possível montar o mapa.</p> : null}
                    {buildButton("outline", build.isError ? "Tentar de novo" : "Montar o mapa")}
                  </div>
                )}
              </section>
            ) : null}
            <TrailMap trail={data} hrefFor={hrefFor} onLocked={setLocked} />
            <MistakesBlock courseId={courseId} mistakes={mistakes.data?.mistakes ?? []} units={data.units} />
            {calibration.data ? <CalibrationBlock calibration={calibration.data} units={data.units} /> : null}
            {/* Sempre montado, para o leitor de tela anunciar; no fim da coluna e preso à base da área visível, perto do nó clicado. */}
            <p role="status" className={locked ? styles.hint : "sr-only"}>
              {locked ? `${locked.label} precisa de: ${missing.join(", ")}` : ""}
            </p>
          </div>
        )}
      </div>
    </>
  );
}
