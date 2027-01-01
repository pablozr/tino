import type { ReviewItem, TrailNode, TrailUnit } from "@tino/core";
import { useState } from "react";
import { EmptyState } from "../ui/EmptyState.tsx";
import { routeHref } from "../app/routes.ts";
import { Cover } from "../covers/Cover.tsx";
import { boardMessages } from "../board/messages.ts";
import { useLanguage } from "../language/language.ts";
import { focusScreenHeading } from "../layout/heading.ts";
import { useOverview } from "../layout/useOverview.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { Button } from "../ui/Button.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { useToday } from "../today/useToday.ts";
import { CalibrationBlock } from "./CalibrationBlock.tsx";
import { MistakesBlock } from "./MistakesBlock.tsx";
import { trailMessages } from "./messages.ts";
import { TrailMap } from "./TrailMap.tsx";
import styles from "./TrailScreen.module.css";
import { useCalibration } from "./useCalibration.ts";
import { useMistakes } from "./useMistakes.ts";
import { useBuildTrail, useTrail } from "./useTrail.ts";

export function TrailScreen({ courseId }: { courseId: string }) {
  const language = useLanguage();
  const text = trailMessages[language];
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
      {text.backToStudy}
    </a>
  );

  if (!data) {
    return (
      <>
        <TopBar title={text.title} />
        {trail.isError && overview && !overview.courses.some((course) => course.id === courseId) ? (
          <div className={styles.empty}>
            <EmptyState href={routeHref({ screen: "today" })} action={text.notFoundAction}>
              {text.notFoundText}
            </EmptyState>
          </div>
        ) : trail.isError ? (
          <ErrorState
            className={styles.message}
            message={text.loadError}
            onRetry={() => void trail.refetch()}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <div className={`${styles.scroll} scroll-fade`}>
            <div className={styles.content}>
              <p role="status" className={styles.secondary}>{text.loading}</p>
            </div>
          </div>
        )}
      </>
    );
  }

  const { title } = data;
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
      : routeHref({ screen: "tutor", draft: boardMessages[language].draft(unit.title, title) });
  }

  const missing = locked
    ? locked.requires
        .map((id) => data.units.flatMap((unit) => unit.nodes).find((node) => node.id === id))
        .filter((node): node is TrailNode => node !== undefined && node.state !== "firme" && node.state !== "andamento")
        .map((node) => node.label)
    : [];

  const buildButton = (variant: "primary" | "outline", label: string) => (
    <Button
      variant={variant}
      onClick={() => {
        build.mutate();
        focusScreenHeading();
      }}
    >
      {label}
    </Button>
  );

  return (
    <>
      <TopBar title={data.title} large>{back}</TopBar>
      <div className={`${styles.scroll} scroll-fade`}>
        {data.mapped === "none" ? (
          <section aria-label={text.mapLabel} className={styles.empty}>
            <p className={styles.secondary}>
              {text.noMap}
            </p>
            {build.isPending ? (
              <p className={styles.secondary}>{text.building}</p>
            ) : (
              <div className={styles.actions}>
                {build.isError ? <p className={styles.secondary}>{text.buildError}</p> : null}
                {buildButton("primary", build.isError ? text.retry : text.buildMap)}
              </div>
            )}
          </section>
        ) : (
          <div className={styles.columns}>
            <div className={styles.map}>
              {data.mapped === "partial" ? (
                <section aria-label={text.partialLabel}>
                  <p className={styles.secondary}>{text.partialText}</p>
                  {build.isPending ? (
                    <p className={styles.secondary}>{text.building}</p>
                  ) : (
                    <div className={styles.actions}>
                      {build.isError ? <p className={styles.secondary}>{text.buildError}</p> : null}
                      {buildButton("outline", build.isError ? text.retry : text.buildMap)}
                    </div>
                  )}
                </section>
              ) : null}
              <TrailMap trail={data} hrefFor={hrefFor} onLocked={setLocked} />
              {/* Sempre montado, para o leitor de tela anunciar; no fim da coluna do mapa e preso à base da área visível, perto do nó clicado. */}
              <p role="status" className={locked ? styles.hint : "sr-only"}>
                {locked ? text.lockedHint(locked.label, missing.join(", ")) : ""}
              </p>
            </div>
            <div className={styles.side}>
              <Cover id={courseId} title={data.title} ribbon className={styles.cover} />
              <MistakesBlock courseId={courseId} mistakes={mistakes.data?.mistakes ?? []} units={data.units} />
              {calibration.data ? <CalibrationBlock calibration={calibration.data} units={data.units} /> : null}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
