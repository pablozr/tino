import { openFragileSteps } from "@tino/core";
import type { Assessment, FragileStep, VaultPort } from "@tino/core";

/** Passos frágeis que ainda voltam, do mais recente ao mais antigo; aula apagada, ilegível ou de curso arquivado fica de fora. */
export async function readFragileSteps(vault: VaultPort, archived: readonly string[], assessments: Assessment[], now: Date): Promise<FragileStep[]> {
  const stepAnswers = await vault.readStepAnswers();
  const read = await Promise.all(
    Object.keys(stepAnswers.lessons).map(async (key) => {
      const [courseId = "", lessonId = ""] = key.split("/");
      if (archived.includes(courseId)) return [];
      const lesson = await vault.readLesson({ courseId, lessonId });
      return lesson.ok ? openFragileSteps({ courseId, lessons: [lesson.value], stepAnswers, assessments, now }) : [];
    }),
  );
  return read.flat().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
