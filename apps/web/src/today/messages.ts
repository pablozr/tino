import { plural } from "../layout/studies.ts";

const pt = {
  sessionTitle: (minutes: number) => `Sessão de ${plural(minutes, "minuto", "minutos")}`,
  reviewOnly: (cards: number, minutes: number) =>
    `Nenhuma aula nova hoje. Revise ${plural(cards, "cartão", "cartões")} em ${plural(minutes, "minuto", "minutos")} para firmar o que já estudou.`,
  today: "hoje",
  tomorrow: "amanhã",
  nextReview: (day: string, cards: number) => `Próxima revisão: ${day}, com ${plural(cards, "cartão", "cartões")}.`,
  sessions: (count: number) => plural(count, "sessão", "sessões"),
  emptyInterview: "O orientador ainda não te conhece. Seu primeiro estudo nasce na conversa: conte o assunto e quanto tempo por dia você tem para estudar.",
  emptyWithCourse: "Nada pendente hoje. Peça a próxima aula ao orientador.",
  emptyWithoutCourse: "Nenhuma aula escrita ainda. Diga ao orientador o que quer estudar.",
};

const en: typeof pt = {
  sessionTitle: (minutes) => `${minutes}-minute session`,
  reviewOnly: (cards, minutes) =>
    `No new lesson today. Review ${plural(cards, "card", "cards")} in ${plural(minutes, "minute", "minutes")} to reinforce what you have already studied.`,
  today: "today",
  tomorrow: "tomorrow",
  nextReview: (day, cards) => `Next review: ${day}, with ${plural(cards, "card", "cards")}.`,
  sessions: (count) => plural(count, "session", "sessions"),
  emptyInterview: "The tutor doesn't know you yet. Your first course starts in the chat: say what you want to learn and how much time you have to study each day.",
  emptyWithCourse: "Nothing left for today. Ask the tutor for the next lesson.",
  emptyWithoutCourse: "No lessons written yet. Tell the tutor what you want to study.",
};

export const todayMessages = { pt, en };
