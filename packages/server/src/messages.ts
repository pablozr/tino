import type { Language, LanguagePreference, TutorErrorKind } from "@tino/core";

const pt = {
  forbiddenHost: "Host não permitido.",
  forbiddenOrigin: "Origem não permitida.",
  invalidInput: "Entrada inválida.",
  payloadTooLarge: "Corpo grande demais.",
  invalidJson: "JSON inválido.",
  unsupportedEncoding: "Codificação não suportada.",
  internalError: "erro interno",
  sendJson: "Envie application/json.",
  routeNotFound: (method: string, path: string) => `Rota não encontrada: ${method} ${path}`,
  courseNotFound: (courseId: string) => `Curso não encontrado: ${courseId}`,
  lessonNotFound: (reference: string) => `Aula não encontrada: ${reference}`,
  sessionItemNotFound: (id: string) => `Item não encontrado na sessão: ${id}`,
  conceptMapBuilding: "O mapa deste curso já está sendo montado.",
  conceptMapAlreadyBuilt: "O mapa deste curso já está montado.",
  conceptMapPlanChanged: "O plano mudou enquanto o mapa era montado. Tente de novo.",
  modelUnavailable: "Modelo ou esforço indisponível no catálogo do motor.",
  languageChoiceUnavailable: "A escolha de idioma ainda não está disponível.",
  savedNotFound: "Guardado não encontrado.",
  savedAlreadyResolved: "O guardado já foi resolvido.",
  todaysSessionMissing: "Ainda não há sessão de hoje.",
  cardNotInTodayReview: "Este cartão não está na revisão de hoje.",
  cardAnsweredNoAssessment: "O cartão já foi respondido, mas a avaliação não foi encontrada.",
  cardNotInReviewState: "O cartão ainda não entrou no estado da revisão.",
  cardOptionOutOfRange: "Opção fora do intervalo do cartão.",
  exerciseNotAnswered: "O exercício desta aula ainda não foi respondido.",
  exerciseOptionOutOfRange: "Opção fora do intervalo do exercício.",
  reviewNotInTodaySession: "Esta revisão não está na sessão de hoje.",
  tutorFailedMidResponse: "O orientador falhou no meio da resposta.",
  notices: {
    limit: "O orientador não respondeu (limite do plano). Sessão montada pelo app.",
    auth: "Para usar o orientador, abra o terminal, execute claude auth login e entre com sua conta do Claude no navegador. Você pode continuar a sessão montada pelo app.",
    network: "Sem conexão com o orientador. Sessão montada pelo app.",
    invalid: "O orientador devolveu uma sessão inválida. Sessão montada pelo app.",
    timeout: "O orientador demorou demais. Sessão montada pelo app.",
    unknown: "O orientador não respondeu. Sessão montada pelo app.",
  } satisfies Record<TutorErrorKind, string>,
  reviewTitle: (lessonTitle: string) => `Revisão: ${lessonTitle}`,
  fake: {
    status: "Modo de teste: escrevendo.",
    thinking: ["Vou olhar a aula. ", "Depois busco nas suas notas. ", "Então respondo."],
    readLesson: "Leu a aula",
    searchNotes: "Buscou nas suas notas",
    searchDetail: "funções puras",
    action: "Ação de exemplo (modo de teste)",
    demoReply: [
      "Modo de teste. Esta resposta mostra os blocos ricos do chat.",
      "| Termo | Significado |\n| --- | --- |\n| Função pura | Mesma entrada, mesma saída |\n| Efeito | Algo além do valor devolvido |",
      "> Ideia-chave: separe o que calcula do que age no mundo.",
      "```mermaid\ngraph LR; A-->B\n```",
      '```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40" width="240"><rect width="120" height="40" rx="6" fill="#131417"/><circle cx="20" cy="20" r="8" fill="#5e6ad2"/><text x="38" y="25" font-size="12" fill="#e6e6e6">Exemplo</text></svg>\n```',
    ].join("\n\n"),
    noPendingLesson: "Nenhuma aula pendente.",
    rationale: "Sessão de teste: próxima aula.",
  },
};

const en: typeof pt = {
  forbiddenHost: "Host not allowed.",
  forbiddenOrigin: "Origin not allowed.",
  invalidInput: "Invalid input.",
  payloadTooLarge: "Request body too large.",
  invalidJson: "Invalid JSON.",
  unsupportedEncoding: "Unsupported encoding.",
  internalError: "Internal error.",
  sendJson: "Send application/json.",
  routeNotFound: (method, path) => `Route not found: ${method} ${path}`,
  courseNotFound: (courseId) => `Course not found: ${courseId}`,
  lessonNotFound: (reference) => `Lesson not found: ${reference}`,
  sessionItemNotFound: (id) => `Session item not found: ${id}`,
  conceptMapBuilding: "This course's map is already being built.",
  conceptMapAlreadyBuilt: "This course's map is already built.",
  conceptMapPlanChanged: "The plan changed while the map was being built. Try again.",
  modelUnavailable: "Model or effort unavailable in the engine catalog.",
  languageChoiceUnavailable: "The language choice is not available yet.",
  savedNotFound: "Saved item not found.",
  savedAlreadyResolved: "The saved item has already been resolved.",
  todaysSessionMissing: "There is no session for today yet.",
  cardNotInTodayReview: "This card is not in today's review.",
  cardAnsweredNoAssessment: "The card has already been answered, but the assessment was not found.",
  cardNotInReviewState: "The card has not entered the review state yet.",
  cardOptionOutOfRange: "Option outside the card's range.",
  exerciseNotAnswered: "This lesson's exercise has not been answered yet.",
  exerciseOptionOutOfRange: "Option outside the exercise's range.",
  reviewNotInTodaySession: "This review is not in today's session.",
  tutorFailedMidResponse: "The tutor failed in the middle of the response.",
  notices: {
    limit: "The tutor did not respond (plan limit). Session put together by the app.",
    auth: "To use the tutor, open the terminal, run claude auth login and sign in with your Claude account in the browser. You can continue with the session put together by the app.",
    network: "No connection to the tutor. Session put together by the app.",
    invalid: "The tutor returned an invalid session. Session put together by the app.",
    timeout: "The tutor took too long. Session put together by the app.",
    unknown: "The tutor did not respond. Session put together by the app.",
  },
  reviewTitle: (lessonTitle) => `Review: ${lessonTitle}`,
  fake: {
    status: "Test mode: writing.",
    thinking: ["Let me look at the lesson. ", "Then I'll search your notes. ", "Now I'll answer."],
    readLesson: "Read the lesson",
    searchNotes: "Searched your notes",
    searchDetail: "pure functions",
    action: "Example action (test mode)",
    demoReply: [
      "Test mode. This reply shows the chat's rich blocks.",
      "| Term | Meaning |\n| --- | --- |\n| Pure function | Same input, same output |\n| Effect | Something beyond the returned value |",
      "> Key idea: separate what computes from what acts on the world.",
      "```mermaid\ngraph LR; A-->B\n```",
      '```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40" width="240"><rect width="120" height="40" rx="6" fill="#131417"/><circle cx="20" cy="20" r="8" fill="#5e6ad2"/><text x="38" y="25" font-size="12" fill="#e6e6e6">Example</text></svg>\n```',
    ].join("\n\n"),
    noPendingLesson: "No lesson pending.",
    rationale: "Test session: next lesson.",
  },
};

type ServerMessages = typeof pt;

export const serverMessages = { pt, en } satisfies Record<Language, ServerMessages>;

export async function currentLanguage(language?: LanguagePreference): Promise<Language> {
  return language ? language.current() : "pt";
}

export async function serverMessagesFor(language?: LanguagePreference): Promise<ServerMessages> {
  return serverMessages[await currentLanguage(language)];
}

/** Localiza só a resposta da API: o aviso guardado em today.json continua canônico em português. */
export function localizeNotice(notice: string | null, language: Language): string | null {
  if (notice === null || language === "pt") return notice;
  for (const kind of Object.keys(serverMessages.pt.notices) as TutorErrorKind[]) {
    if (serverMessages.pt.notices[kind] === notice) return serverMessages[language].notices[kind];
  }
  return notice;
}
