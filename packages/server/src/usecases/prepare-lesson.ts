import { localizeAgentError } from "@tino/agent";
import type { LanguagePreference, LessonRef, TutorPort, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { currentLanguage, serverMessages } from "../messages.ts";

/**
 * Pede ao autor a próxima aula planejada do curso. Aula já escrita não gera outra. O autor leva minutos e usa a fila
 * de escrita só para gravar: não chamar de dentro da fila, que trava.
 */
export async function prepareLesson(deps: { vault: VaultPort; tutor: TutorPort; language?: LanguagePreference }, ref: LessonRef, signal: AbortSignal, onResearch?: (researching: boolean) => void): Promise<void> {
  const { vault, tutor } = deps;
  const { courseId, lessonId } = ref;
  const language = await currentLanguage(deps.language);
  const t = serverMessages[language];
  const { courses, issues } = await vault.listCourses(courseId);
  const course = courses[0];
  if (!course) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
  if (course.lessons.some((lesson) => lesson.id === lessonId)) return;
  // Aula com erro no arquivo aparece como planejada; escrever apagaria o que o aluno deixou lá.
  if (issues.some(({ path }) => path === `cursos/${courseId}/${lessonId}.md`)) throw new HttpError(409, "conflict", t.lessonUnreadable);
  const planned = course.planned.find((item) => item.id === lessonId);
  if (!planned) throw new HttpError(404, "not_found", t.lessonNotFound(`${courseId}/${lessonId}`));
  if (planned !== course.planned[0]) throw new HttpError(409, "conflict", t.lessonNotNext);

  const prepared = await tutor.prepareLesson({ ...ref, brief: planned.title, signal, ...(onResearch ? { onResearch } : {}) });
  if (!prepared.ok) throw new HttpError(502, "upstream_failed", localizeAgentError(prepared.error.message, language));
}
