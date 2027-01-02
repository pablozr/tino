import type { Language, LanguagePreference, TutorErrorKind } from "@tino/core";

const pt = {
  forbiddenHost: "Host não permitido.",
  forbiddenOrigin: "Origem não permitida.",
  invalidInput: "Entrada inválida.",
  payloadTooLarge: "Este texto é longo demais. Encurte e envie de novo.",
  textTooLong: (limit: number) => `Este texto é longo demais: o limite é de ${limit.toLocaleString("pt-BR")} caracteres. Encurte e envie de novo.`,
  saveBlocked: (file: string) => `O Tino não terminou de salvar: o arquivo "${file}" está em uso por outro programa ou é somente leitura. Libere o arquivo e tente de novo.`,
  openBlocked: (file: string) => `O Tino não conseguiu abrir "${file}": o arquivo está em uso por outro programa ou sem permissão. Libere o arquivo e tente de novo.`,
  diskFull: "O Tino não terminou de salvar: o disco está cheio. Libere espaço e tente de novo.",
  invalidJson: "JSON inválido.",
  unsupportedEncoding: "Codificação não suportada.",
  internalError: "erro interno",
  sendJson: "Envie application/json.",
  routeNotFound: (method: string, path: string) => `Rota não encontrada: ${method} ${path}`,
  courseNotFound: (courseId: string) => `Curso não encontrado: ${courseId}`,
  lessonNotFound: (reference: string) => `Aula não encontrada: ${reference}`,
  sessionItemNotFound: (id: string) => `Item não encontrado na sessão: ${id}`,
  courseArchived: "Este estudo está arquivado. Desarquive antes de colocá-lo em foco.",
  planUnreadable: "O arquivo plano.md tem um erro. Corrija o arquivo antes de trocar o foco.",
  routineUnreadable: "O arquivo rotina.json tem um erro. Corrija ou apague o arquivo antes de mudar a rotina.",
  routineChanged: "O arquivo rotina.json mudou depois que a rotina foi aberta. Abra a rotina de novo antes de salvar.",
  directionNotFound: "Direção não encontrada. Ela pode ter sido apagada ou ter um erro no arquivo.",
  directionWatchOnly: "Ainda falta evidência para começar por esta direção. Por enquanto, só observe.",
  directionChanged: "O arquivo deste rumo mudou ou tem um erro. Abra o Rumo de novo antes de escolher.",
  reviewedDirectionChanged: "O rumo que você conferiu mudou. Use “Rever o texto” e confira de novo.",
  directionBusy: "O Rumo já está pesquisando ou criando um estudo. Espere terminar ou cancele.",
  courseUnreadable: "O arquivo do curso desta direção tem um erro. Corrija ou apague o arquivo antes de continuar.",
  lessonPreparing: "A próxima aula deste estudo já está sendo preparada.",
  chatRunning: "O Tino ainda está respondendo nesta conversa. Espere terminar ou clique em Parar.",
  lessonNotNext: "Esta não é a próxima aula do plano. Prepare antes a que vem primeiro.",
  lessonUnreadable: "O arquivo desta aula tem um erro. Corrija ou apague o arquivo antes de preparar a aula.",
  conceptMapBuilding: "O mapa deste curso já está sendo montado.",
  conceptMapAlreadyBuilt: "O mapa deste curso já está montado.",
  conceptMapPlanChanged: "O plano mudou enquanto o mapa era montado. Tente de novo.",
  engineUpdateFailed: "Não foi possível atualizar a CLI do provedor.",
  modelUnavailable: "Modelo ou esforço indisponível no catálogo do motor.",
  languageChoiceUnavailable: "A escolha de idioma ainda não está disponível.",
  savedNotFound: "Guardado não encontrado.",
  backupNotFound: "Cópia não encontrada.",
  restoreNotStarted: "Nada mudou nos seus estudos: não deu para começar a restauração. Confira o espaço em disco e tente de novo.",
  restoreBlocked: (file: string) => `Nada mudou nos seus estudos: o arquivo "${file}" está bloqueado ou é somente leitura. Libere o arquivo e tente de novo.`,
  restoreLink: (file: string) => `Nada mudou nos seus estudos: no caminho de "${file}" há um link, ou uma pasta no lugar de um arquivo (ou o contrário), e o Tino não grava ali. Tire-o do lugar e tente de novo.`,
  restoreStopped: (file: string, marked: boolean) =>
    `A restauração parou no meio, no arquivo "${file}". ${marked ? 'A cópia marcada "Antes da restauração que parou" é de antes da primeira tentativa. O que você estudou depois dela está na cópia "Antes de restaurar" mais recente. ' : ""}Libere o arquivo e restaure de novo.`,
  savedAlreadyResolved: "O guardado já foi resolvido.",
  todaysSessionMissing: "Ainda não há sessão de hoje.",
  cardNotInTodayReview: "Este cartão não está na revisão de hoje.",
  cardQuestionChanged: "A pergunta deste cartão mudou. Volte para Agora e abra a revisão de novo.",
  cardAnsweredNoAssessment: "O cartão já foi respondido, mas a avaliação não foi encontrada.",
  cardNotInReviewState: "O cartão ainda não entrou no estado da revisão.",
  cardOptionOutOfRange: "Opção fora do intervalo do cartão.",
  cardOptionMissing: "Escolha uma opção do cartão antes de enviar.",
  exerciseNotAnswered: "O exercício desta aula ainda não foi respondido.",
  exerciseOptionOutOfRange: "Opção fora do intervalo do exercício.",
  exerciseOptionMissing: "Escolha uma opção do exercício antes de enviar.",
  stepNotFound: "Passo não encontrado nesta aula.",
  stepChanged: "Este passo mudou. Reabra a aula para responder à pergunta nova.",
  stepOutOfTurn: "Esta pergunta do passo não está aberta.",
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
};

const en: typeof pt = {
  forbiddenHost: "Host not allowed.",
  forbiddenOrigin: "Origin not allowed.",
  invalidInput: "Invalid input.",
  payloadTooLarge: "This text is too long. Shorten it and send it again.",
  textTooLong: (limit) => `This text is too long: the limit is ${limit.toLocaleString("en-US")} characters. Shorten it and send it again.`,
  saveBlocked: (file) => `Tino didn't finish saving: the file "${file}" is in use by another program or read-only. Free the file and try again.`,
  openBlocked: (file) => `Tino couldn't open "${file}": the file is in use by another program or you don't have permission. Free the file and try again.`,
  diskFull: "Tino didn't finish saving: the disk is full. Free up space and try again.",
  invalidJson: "Invalid JSON.",
  unsupportedEncoding: "Unsupported encoding.",
  internalError: "Internal error.",
  sendJson: "Send application/json.",
  routeNotFound: (method, path) => `Route not found: ${method} ${path}`,
  courseNotFound: (courseId) => `Course not found: ${courseId}`,
  lessonNotFound: (reference) => `Lesson not found: ${reference}`,
  sessionItemNotFound: (id) => `Session item not found: ${id}`,
  courseArchived: "This study is archived. Unarchive it before putting it in focus.",
  planUnreadable: "The plano.md file has an error. Fix the file before changing the focus.",
  routineUnreadable: "The rotina.json file has an error. Fix or delete the file before changing the routine.",
  routineChanged: "The rotina.json file changed after the routine was opened. Open the routine again before saving.",
  directionNotFound: "Direction not found. It may have been deleted or its file may have an error.",
  directionWatchOnly: "There is not enough evidence to start with this direction yet. For now, just watch it.",
  directionChanged: "This direction's file changed or has an error. Open Direction again before choosing.",
  reviewedDirectionChanged: "The direction you checked has changed. Use “Review the text” and check it again.",
  directionBusy: "Direction is already researching or creating a study. Wait for it to finish or cancel it.",
  courseUnreadable: "The course file for this direction has an error. Fix or delete the file before continuing.",
  lessonPreparing: "This study's next lesson is already being prepared.",
  chatRunning: "Tino is still replying in this conversation. Wait for it to finish or click Stop.",
  lessonNotNext: "This is not the next lesson in the plan. Prepare the one that comes first.",
  lessonUnreadable: "This lesson's file has an error. Fix or delete the file before preparing the lesson.",
  conceptMapBuilding: "This course's map is already being built.",
  conceptMapAlreadyBuilt: "This course's map is already built.",
  conceptMapPlanChanged: "The plan changed while the map was being built. Try again.",
  engineUpdateFailed: "Couldn't update the provider's CLI.",
  modelUnavailable: "Model or effort unavailable in the engine catalog.",
  languageChoiceUnavailable: "The language choice is not available yet.",
  savedNotFound: "Saved item not found.",
  backupNotFound: "Backup not found.",
  restoreNotStarted: "Nothing changed in your courses: the restore couldn't start. Check your disk space and try again.",
  restoreBlocked: (file) => `Nothing changed in your courses: the file "${file}" is locked or read-only. Free the file and try again.`,
  restoreLink: (file) => `Nothing changed in your courses: there is a link, or a folder in place of a file (or the reverse), in the path of "${file}", and Tino doesn't write there. Move it away and try again.`,
  restoreStopped: (file, marked) =>
    `The restore stopped midway, at the file "${file}". ${marked ? 'The copy marked "Before the restore that stopped" is from before the first attempt. Anything you studied after it is in the latest "Before restore" copy. ' : ""}Free the file and restore again.`,
  savedAlreadyResolved: "The saved item has already been resolved.",
  todaysSessionMissing: "There is no session for today yet.",
  cardNotInTodayReview: "This card is not in today's review.",
  cardQuestionChanged: "This card's question has changed. Go back to Now and open the review again.",
  cardAnsweredNoAssessment: "The card has already been answered, but the assessment was not found.",
  cardNotInReviewState: "The card has not entered the review state yet.",
  cardOptionOutOfRange: "Option outside the card's range.",
  cardOptionMissing: "Choose one of the card's options before sending.",
  exerciseNotAnswered: "This lesson's exercise has not been answered yet.",
  exerciseOptionOutOfRange: "Option outside the exercise's range.",
  exerciseOptionMissing: "Choose one of the exercise's options before sending.",
  stepNotFound: "Step not found in this lesson.",
  stepChanged: "This step has changed. Reopen the lesson to answer the new question.",
  stepOutOfTurn: "This question of the step is not open.",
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
