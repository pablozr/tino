const pt = {
  savedCount: (count: number) => count === 1 ? "1 guardado" : `${count} guardados`,
  discard: "Descartar",
  draft: (title: string, course: string) => `Escreva a aula "${title}" do estudo ${course}`,
  saveLink: "Guardar link",
  saveInput: "Link ou assunto",
  saveHint: "Link ou o que te interessou. O orientador traz isso na conversa.",
  saveError: "Não foi possível guardar. Tente de novo.",
  cancel: "Cancelar",
  saving: "Guardando…",
  save: "Guardar",
  savedNow: "guardado agora",
  savedToday: "guardado hoje",
  savedYesterday: "guardado ontem",
  savedDaysAgo: (days: number) => `guardado há ${days} dias`,
  note: "nota",
};

const en: typeof pt = {
  savedCount: (count) => count === 1 ? "1 saved item" : `${count} saved items`,
  discard: "Discard",
  draft: (title, course) => `Write the lesson "${title}" for the course ${course}`,
  saveLink: "Save link",
  saveInput: "Link or subject",
  saveHint: "A link or whatever caught your interest. The tutor brings it up in the chat.",
  saveError: "Couldn't save it. Try again.",
  cancel: "Cancel",
  saving: "Saving…",
  save: "Save",
  savedNow: "saved just now",
  savedToday: "saved today",
  savedYesterday: "saved yesterday",
  savedDaysAgo: (days) => `saved ${days} days ago`,
  note: "note",
};

export const boardMessages = { pt, en };
