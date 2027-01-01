import { lessonCards, lessonRefKey } from "@tino/core";
import type { Assessment, LessonRef, VaultPort } from "@tino/core";

type WaitingCard = LessonRef & { cardId: string };

/** Ids dos cartões de cada aula, por `lessonRefKey`; a aula apagada ou ilegível fica de fora. */
export async function readLessonCards(vault: VaultPort, refs: LessonRef[]): Promise<Map<string, Set<string>>> {
  const unique = new Map(refs.map(({ courseId, lessonId }) => [lessonRefKey({ courseId, lessonId }), { courseId, lessonId }]));
  const read = await Promise.all(
    [...unique].map(async ([key, ref]) => {
      const lesson = await vault.readLesson(ref);
      return lesson.ok ? [[key, new Set(lessonCards(lesson.value).map((card) => card.id))] as const] : [];
    }),
  );
  return new Map(read.flat());
}

/** Cartões de texto cuja resposta ainda está sem nota. */
export function ungradedCards(assessments: Assessment[]): WaitingCard[] {
  return assessments.flatMap(({ status, item }) => (status === "pendente" && item.target === "card" ? [item] : []));
}

/** Quantos deles ainda têm aula e cartão para o corretor ler. */
export function gradable(waiting: WaitingCard[], cards: Map<string, Set<string>>): number {
  return waiting.filter((item) => cards.get(lessonRefKey(item))?.has(item.cardId)).length;
}
