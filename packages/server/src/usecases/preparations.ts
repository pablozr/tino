import type { LanguagePreference, LessonRef, TutorPort, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { createRunningWork } from "../queue/running-work.ts";
import { prepareLesson } from "./prepare-lesson.ts";

/**
 * As escritas de aula em andamento, uma por curso: a pedida na tela e a que a escolha do Rumo encadeia passam por aqui,
 * então nenhuma paga duas vezes.
 */
export function createPreparations(deps: { vault: VaultPort; tutor: TutorPort; language?: LanguagePreference }) {
  const running = createRunningWork<LessonRef>();
  // A última falha de cada curso, para quem saiu da tela encontrá-la ao voltar. Some ao tentar de novo ou dispensar.
  const failures = new Map<string, { ref: LessonRef; error: string }>();
  const researching = new Set<string>();
  return {
    ...running,
    failures,
    /** Se a escrita em andamento no curso pesquisa na web. */
    isResearching: (courseId: string) => researching.has(courseId),
    /** Devolve `false`, sem chamar o autor, se o curso já tem uma escrita em andamento. */
    write(ref: LessonRef): Promise<boolean> {
      return running.run(ref.courseId, ref, async (signal) => {
        failures.delete(ref.courseId);
        try {
          await prepareLesson(deps, ref, signal, (on) => void (on ? researching.add(ref.courseId) : researching.delete(ref.courseId)));
        } catch (error) {
          if (!signal.aborted && error instanceof HttpError && error.code === "upstream_failed") failures.set(ref.courseId, { ref, error: error.message });
          throw error;
        } finally {
          researching.delete(ref.courseId);
        }
      });
    },
  };
}
