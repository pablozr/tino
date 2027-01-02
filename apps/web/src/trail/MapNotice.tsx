import type { Trail, TrailResponse } from "@tino/core";
import { useLanguage } from "../language/language.ts";
import { focusScreenHeading } from "../layout/heading.ts";
import { Button } from "../ui/Button.tsx";
import styles from "./MapNotice.module.css";
import { trailMessages } from "./messages.ts";
import { useBuildTrail } from "./useTrail.ts";

/** O mapa de conceitos falta ou está incompleto: diz isso e oferece montar. O caminho funciona sem ele. */
export function MapNotice({ courseId, mapped, server }: { courseId: string; mapped: Exclude<Trail["mapped"], "full">; server: TrailResponse["build"] }) {
  const text = trailMessages[useLanguage()];
  const build = useBuildTrail(courseId);
  const running = build.pending || server?.state === "running";
  const error = running ? null : server?.state === "failed" ? (server.error ?? text.buildError) : build.failed ? text.buildError : null;
  return (
    <section aria-label={mapped === "none" ? text.mapLabel : text.partialLabel} className={styles.notice}>
      <p role={error === null ? "status" : "alert"}>{running ? text.building : error !== null ? error : mapped === "none" ? text.noMap : text.partialText}</p>
      <Button
        key={running ? "cancel" : "build"}
        variant="outline"
        onClick={() => {
          if (running) void build.cancel();
          else build.start();
          focusScreenHeading();
        }}
      >
        {running ? text.cancelBuild : error !== null ? text.retry : text.buildMap}
      </Button>
    </section>
  );
}
