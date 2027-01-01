import type { Trail } from "@tino/core";
import { useLanguage } from "../language/language.ts";
import { focusScreenHeading } from "../layout/heading.ts";
import { Button } from "../ui/Button.tsx";
import styles from "./MapNotice.module.css";
import { trailMessages } from "./messages.ts";
import { useBuildTrail } from "./useTrail.ts";

/** O mapa de conceitos falta ou está incompleto: diz isso e oferece montar. O caminho funciona sem ele. */
export function MapNotice({ courseId, mapped }: { courseId: string; mapped: Exclude<Trail["mapped"], "full"> }) {
  const text = trailMessages[useLanguage()];
  const build = useBuildTrail(courseId);
  return (
    <section aria-label={mapped === "none" ? text.mapLabel : text.partialLabel} className={styles.notice}>
      <p>{build.isPending ? text.building : build.isError ? text.buildError : mapped === "none" ? text.noMap : text.partialText}</p>
      {build.isPending ? null : (
        <Button
          variant="outline"
          onClick={() => {
            build.mutate();
            focusScreenHeading();
          }}
        >
          {build.isError ? text.retry : text.buildMap}
        </Button>
      )}
    </section>
  );
}
