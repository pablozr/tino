import { conceptStats, lessonRefKey, renderAssessmentsSection, replaceAssessmentsSection } from "@tino/core";
import type { Lesson, VaultPort } from "@tino/core";

/**
 * Recalcula a seção "Avaliações" do perfil a partir das avaliações corrigidas. Não cria o perfil (isso mudaria a entrevista)
 * e só grava quando o texto muda, para o watcher do perfil não disparar à toa. Roda dentro da fila de escrita de quem a chama.
 */
export async function refreshProfileAssessments(vault: VaultPort, now: Date): Promise<void> {
  const profile = await vault.readProfile();
  if (profile === null) return;
  const assessments = (await vault.listAssessments()).filter((a) => a.status === "corrigida");
  const lessons = new Map<string, Lesson>();
  for (const a of assessments) {
    const key = lessonRefKey(a.item);
    if (lessons.has(key)) continue;
    const found = await vault.readLesson({ courseId: a.item.courseId, lessonId: a.item.lessonId });
    if (found.ok) lessons.set(key, found.value);
  }
  const body = replaceAssessmentsSection(profile.body, renderAssessmentsSection(conceptStats(assessments, lessons, await vault.readReviewState(), now)));
  if (body !== profile.body) await vault.writeProfile({ ...profile, body });
}
