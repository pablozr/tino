import { localizeAgentError } from "@tino/agent";
import type { LanguagePreference } from "@tino/core";
import type { TutorPort, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { currentLanguage, serverMessages } from "../messages.ts";
import { readOutlineLessons } from "./read-outline-lessons.ts";

/**
 * Monta o mapa de conceitos do plano e grava no curso. O modelo leva minutos: roda fora da fila de escrita,
 * que só cobre reler, conferir que o plano não mudou e gravar. Não chamar de dentro da fila: trava.
 */
export async function buildConceptMap(
  deps: { vault: VaultPort; tutor: TutorPort; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference },
  courseId: string,
  signal: AbortSignal,
): Promise<void> {
  const { vault, tutor, serialize } = deps;
  const language = await currentLanguage(deps.language);
  const t = serverMessages[language];
  const found = await vault.readCourse(courseId);
  if (!found.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
  const course = found.value;
  if (course.outline.every((item) => item.concepts !== undefined)) throw new HttpError(409, "conflict", t.conceptMapAlreadyBuilt);
  const lessons = await readOutlineLessons(vault, course);
  const built = await tutor.buildConceptMap({ course, lessons, signal });
  if (!built.ok) throw new HttpError(502, "upstream_failed", localizeAgentError(built.error.message, language));
  await serialize(async () => {
    if (signal.aborted) return;
    const latest = await vault.readCourse(courseId);
    if (!latest.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    if (JSON.stringify(latest.value.outline) !== JSON.stringify(course.outline)) {
      throw new HttpError(409, "conflict", t.conceptMapPlanChanged);
    }
    await vault.writeCourse({ ...latest.value, outline: built.value.outline });
  });
}
