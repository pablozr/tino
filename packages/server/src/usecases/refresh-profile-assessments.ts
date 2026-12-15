import { conceptStats, lessonRefKey, renderAssessmentsSection, replaceAssessmentsSection } from "@tino/core";
import type { Language, Lesson, VaultPort } from "@tino/core";

/**
 * Recalcula a seção "Avaliações" do perfil a partir das avaliações corrigidas. Não cria o perfil (isso mudaria a entrevista)
 * e só grava quando o texto muda, para o watcher do perfil não disparar à toa. Roda dentro da fila de escrita de quem a chama.
 */
export async function refreshProfileAssessments(vault: VaultPort, now: Date, language: Language = "pt"): Promise<void> {
  const profile = await vault.readProfile();
  if (profile === null) return;
  const assessments = (await vault.listAssessments()).filter((a) => a.status === "corrigida");
  const refs = new Map(assessments.map((a) => [lessonRefKey(a.item), a.item] as const));
  const read = await Promise.all([...refs].map(async ([key, ref]) => [key, await vault.readLesson({ courseId: ref.courseId, lessonId: ref.lessonId })] as const));
  const lessons = new Map<string, Lesson>(read.flatMap(([key, found]) => (found.ok ? [[key, found.value] as const] : [])));
  const body = replaceAssessmentsSection(profile.body, renderAssessmentsSection(conceptStats(assessments, lessons, await vault.readReviewState(), now), language));
  if (body !== profile.body) await vault.writeProfile({ ...profile, body });
}
