import { cardQuestion, lessonCards, lessonRefKey } from "@tino/core";
import type { Assessment, Card, LessonRef, TodaySession, VaultPort } from "@tino/core";

type WaitingCard = LessonRef & { cardId: string; variant: boolean };

/** Cartões de cada aula, por id, em `lessonRefKey`; a aula apagada ou ilegível fica de fora. */
export async function readLessonCards(vault: VaultPort, refs: LessonRef[]): Promise<Map<string, Map<string, Card>>> {
  const unique = new Map(refs.map(({ courseId, lessonId }) => [lessonRefKey({ courseId, lessonId }), { courseId, lessonId }]));
  const read = await Promise.all(
    [...unique].map(async ([key, ref]) => {
      const lesson = await vault.readLesson(ref);
      return lesson.ok ? [[key, new Map(lessonCards(lesson.value).map((card) => [card.id, card]))] as const] : [];
    }),
  );
  return new Map(read.flat());
}

export function openReviewLessons(session: TodaySession): LessonRef[] {
  return session.items.flatMap((item) => (item.kind === "review" && item.status === "pending" ? [item.lessonRef] : []));
}

/**
 * A sessão sem os cartões por responder que não existem mais (aula apagada, ilegível ou editada depois de montado o dia):
 * responder a eles dá erro, e eles prenderiam o próximo passo e a revisão. O `hoje.json` não muda; se a aula voltar, eles voltam.
 */
export function answerable(session: TodaySession, cards: Map<string, Map<string, Card>>): TodaySession {
  return {
    ...session,
    items: session.items.flatMap((item) => {
      if (item.kind !== "review" || item.status !== "pending") return [item];
      const left = item.cards.filter((card) => card.status === "answered" || cards.get(lessonRefKey(item.lessonRef))?.has(card.id));
      if (left.length === 0) return [];
      return [{ ...item, cards: left, status: left.every((card) => card.status === "answered") ? ("done" as const) : item.status }];
    }),
  };
}

/** Cartões de texto cuja resposta ainda está sem nota. */
export function ungradedCards(assessments: Assessment[]): WaitingCard[] {
  return assessments.flatMap(({ status, item, variant }) => (status === "pendente" && item.target === "card" ? [{ ...item, variant: variant === true }] : []));
}

/** Quantos deles ainda têm na aula a pergunta respondida, para o corretor ler. */
export function gradable(waiting: WaitingCard[], cards: Map<string, Map<string, Card>>): number {
  return waiting.filter((item) => {
    const card = cards.get(lessonRefKey(item))?.get(item.cardId);
    return card !== undefined && cardQuestion(card, item.variant) !== undefined;
  }).length;
}
