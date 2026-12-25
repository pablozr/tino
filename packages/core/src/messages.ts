import type { LanguageValue as Language } from "./api/language.schema.ts";

type CoreConfidence = "chute" | "acho" | "certeza";

/** Qualquer fonte do idioma atual; no servidor, o retorno de createLanguagePreference. */
export type LanguagePreference = { current(): Promise<Language> };

const pt = {
  streak: {
    trailing: (days: number) => `Você está há ${days} dias sem sessão.`,
    gap: (days: number) => `Sua maior pausa nos últimos 14 dias foi de ${days} dias.`,
  },
  board: {
    review: (cards: number) => (cards === 1 ? "Revisão · 1 cartão" : `Revisão · ${cards} cartões`),
  },
  session: {
    subtitle: (number: string, summary: string) => `Aula ${number} · ${summary}`,
    reviewTitle: (lessonTitle: string) => `Revisão: ${lessonTitle}`,
    rationaleNoLessons: "Sessão montada pelo app: ainda não há aulas escritas.",
    rationaleReviewAndLesson: (courseTitle: string) => `Sessão montada pelo app: revisão do dia e a próxima aula de ${courseTitle}.`,
    rationaleReviewOnly: "Sessão montada pelo app: revisão do dia.",
    rationaleLessonOnly: (courseTitle: string) => `Sessão montada pelo app: próxima aula de ${courseTitle}.`,
  },
  confidence: { chute: "Chutando", acho: "Acho que sei", certeza: "Tenho certeza" },
};

const en: typeof pt = {
  streak: {
    trailing: (days) => `You haven't had a session for ${days} days.`,
    gap: (days) => `Your longest break in the last 14 days was ${days} days.`,
  },
  board: {
    review: (cards) => (cards === 1 ? "Review · 1 card" : `Review · ${cards} cards`),
  },
  session: {
    subtitle: (number, summary) => `Lesson ${number} · ${summary}`,
    reviewTitle: (lessonTitle) => `Review: ${lessonTitle}`,
    rationaleNoLessons: "Session put together by the app: no lessons written yet.",
    rationaleReviewAndLesson: (courseTitle) => `Session put together by the app: today's review and the next lesson from ${courseTitle}.`,
    rationaleReviewOnly: "Session put together by the app: today's review.",
    rationaleLessonOnly: (courseTitle) => `Session put together by the app: the next lesson from ${courseTitle}.`,
  },
  confidence: { chute: "Guessing", acho: "I think I know", certeza: "I'm sure" },
};

export const coreMessages = { pt, en } satisfies Record<Language, typeof pt>;

/** Rótulo do núcleo no idioma atual; sem idioma, português. */
export function coreText(language: Language = "pt") {
  return coreMessages[language];
}

export function confidenceLabel(confidence: CoreConfidence, language: Language = "pt"): string {
  return coreMessages[language].confidence[confidence];
}
