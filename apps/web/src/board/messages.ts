const pt = {
  notWritten: "ainda não escrita",
  result: (right: number, total: number) => `acertou ${right} de ${total}`,
  backToReview: "voltou para revisão",
  completed: "concluída",
  completedOn: (date: string) => `concluída ${date}`,
  today: "hoje",
  idle: (days: number) => `parado há ${days} dias`,
  savedNow: "guardado agora",
  savedToday: "guardado hoje",
  savedYesterday: "guardado ontem",
  savedDaysAgo: (days: number) => `guardado há ${days} dias`,
  note: "nota",
};

const en: typeof pt = {
  notWritten: "not written yet",
  result: (right, total) => `${right} of ${total} correct`,
  backToReview: "back in review",
  completed: "completed",
  completedOn: (date) => `completed ${date}`,
  today: "today",
  idle: (days) => `idle for ${days} days`,
  savedNow: "saved just now",
  savedToday: "saved today",
  savedYesterday: "saved yesterday",
  savedDaysAgo: (days) => `saved ${days} days ago`,
  note: "note",
};

export const boardMessages = { pt, en };
