import type { AgentAction, CriterionVerdict, FollowUpVerdict, Language, TutorErrorKind } from "@tino/core";

const pt = {
  errors: {
    limit: "O pedido parou por um limite ou por um problema de cobrança. Se o pedido for longo, divida-o em partes. Se atingiu o limite de uso, tente mais tarde. Se houver problema de cobrança, confira sua assinatura do Claude.",
    auth: "Abra o terminal e execute `claude auth login`. Entre no navegador com a conta da sua assinatura do Claude, volte ao Tino e tente de novo.",
    network: "O Tino não conseguiu se comunicar com o Claude. Confira se a internet está funcionando e tente de novo.",
    invalid: "O Tino não conseguiu usar a resposta do orientador. Tente de novo. Se continuar, reformule seu pedido.",
    timeout: "A resposta do orientador demorou mais do que o Tino podia esperar. Tente de novo. Se continuar, divida o pedido em partes menores.",
    unknown: "Ocorreu um erro inesperado ao pedir a resposta do orientador. Tente de novo. Se continuar, feche e reabra o Tino.",
  } satisfies Record<TutorErrorKind, string>,
  authorTimeout: "A escrita passou do tempo limite e foi interrompida. Nada foi gravado. Tente de novo: o Tino recomeça do zero, e o tempo varia de uma vez para outra.",
  researchInvalid: "O Tino não conseguiu usar o resultado da pesquisa. O problema não está nas suas respostas. Tente de novo.",
  codexStart: "Não foi possível iniciar o motor escolhido. Confira a preferência do chat e a instalação do piloto Codex.",
  codexFailed: "O Codex não respondeu. Confira o login da assinatura e a instalação do piloto.",
  steps: {
    readStudyState: "Leu o estado do estudo",
    readLesson: "Leu a aula",
    searchVault: "Buscou nas suas notas",
    authorLesson: "Escreveu a aula",
    checkFix: "Conferiu a correção",
    fixLesson: "Corrigiu a aula",
    authorCourse: "Criou o curso",
    discoverTopics: "Pesquisou assuntos",
    saveInterest: "Guardou o interesse",
    updateSaved: "Atualizou um guardado",
    writeProfile: "Atualizou o perfil",
    writePlan: "Atualizou o plano",
    webSearch: "Pesquisou na web",
    webFetch: "Abriu uma página",
    other: "Usou uma ferramenta",
  },
  status: {
    writingLesson: { before: "Escrevendo a aula ", after: ". Leva alguns minutos." },
    researchingLesson: { before: "Pesquisando fontes e escrevendo a aula ", after: ". Leva alguns minutos." },
    buildingCourse: "Montando o curso. Isso leva de 30 segundos a 2 minutos.",
    researching: "Pesquisando. Isso leva de 1 a 4 minutos.",
  },
  actions: {
    noSubject: "sem assunto",
    becameLesson: "virou aula",
    becameCourse: "virou curso",
    studyPlan: "Plano de estudo",
    profile: "Perfil",
  },
  verdict: { atendido: "atendido", parcial: "parcial", nao_atendido: "não atendido" } satisfies Record<CriterionVerdict, string>,
  followUpVerdict: { fechou: "fechou o buraco", ainda_nao: "ainda não fechou", none: "sem veredito do avaliador" } satisfies Record<FollowUpVerdict | "none", string>,
};

const en: typeof pt = {
  errors: {
    limit: "The request stopped because of a limit or a billing problem. If the request is long, split it into parts. If you reached the usage limit, try again later. If there is a billing problem, check your Claude subscription.",
    auth: "Open the terminal and run `claude auth login`. Sign in in the browser with your Claude subscription account, come back to Tino and try again.",
    network: "Tino could not communicate with Claude. Check that your internet connection is working and try again.",
    invalid: "Tino could not use the tutor's response. Try again. If it keeps happening, rephrase your request.",
    timeout: "The tutor's response took longer than Tino could wait. Try again. If it keeps happening, split the request into smaller parts.",
    unknown: "Something unexpected went wrong while asking the tutor for a response. Try again. If it keeps happening, close and reopen Tino.",
  },
  authorTimeout: "Writing took longer than the time limit and was stopped. Nothing was saved. Try again: Tino starts over, and the time varies from one attempt to the next.",
  researchInvalid: "Tino could not use the research result. The problem is not in your answers. Try again.",
  codexStart: "Tino could not start the selected engine. Check the chat preference and that the Codex pilot is installed.",
  codexFailed: "Codex did not respond. Check your subscription sign-in and that the Codex pilot is installed.",
  steps: {
    readStudyState: "Read the study state",
    readLesson: "Read the lesson",
    searchVault: "Searched your notes",
    authorLesson: "Wrote the lesson",
    checkFix: "Checked the fix",
    fixLesson: "Fixed the lesson",
    authorCourse: "Created the course",
    discoverTopics: "Researched topics",
    saveInterest: "Saved the interest",
    updateSaved: "Updated a saved item",
    writeProfile: "Updated the profile",
    writePlan: "Updated the plan",
    webSearch: "Searched the web",
    webFetch: "Opened a page",
    other: "Used a tool",
  },
  status: {
    writingLesson: { before: "Writing the lesson ", after: ". It takes a few minutes." },
    researchingLesson: { before: "Researching sources and writing the lesson ", after: ". It takes a few minutes." },
    buildingCourse: "Building the course. This takes 30 seconds to 2 minutes.",
    researching: "Researching. This takes 1 to 4 minutes.",
  },
  actions: {
    noSubject: "no subject",
    becameLesson: "became a lesson",
    becameCourse: "became a course",
    studyPlan: "Study plan",
    profile: "Profile",
  },
  verdict: { atendido: "met", parcial: "partial", nao_atendido: "not met" },
  followUpVerdict: { fechou: "closed the gap", ainda_nao: "hasn't closed the gap yet", none: "no verdict from the grader" },
};

export const agentMessages = { pt, en } satisfies Record<Language, typeof pt>;

/** Traduz a mensagem canônica em português vinda da IA para a resposta ao cliente, sem alterar o que foi gravado. */
export function localizeAgentError(message: string, language: Language): string {
  if (language === "pt") return message;
  for (const kind of Object.keys(agentMessages.pt.errors) as TutorErrorKind[]) {
    if (agentMessages.pt.errors[kind] === message) return agentMessages[language].errors[kind];
  }
  if (message === agentMessages.pt.authorTimeout) return agentMessages[language].authorTimeout;
  if (message === agentMessages.pt.researchInvalid) return agentMessages[language].researchInvalid;
  if (message === agentMessages.pt.codexStart) return agentMessages[language].codexStart;
  if (message === agentMessages.pt.codexFailed) return agentMessages[language].codexFailed;
  return message;
}

export function localizeToolStepLabel(label: string, language: Language): string {
  if (language === "pt") return label;
  for (const key of Object.keys(agentMessages.pt.steps) as Array<keyof typeof pt.steps>) {
    if (agentMessages.pt.steps[key] === label) return agentMessages[language].steps[key];
  }
  return label;
}

/** Monta o status ao vivo emitido pela IA; sem idioma, sai o texto canônico em português. */
export function writingLessonStatus(lessonId: string, language: Language = "pt"): string {
  const { before, after } = agentMessages[language].status.writingLesson;
  return `${before}${lessonId}${after}`;
}

/** Aula sobre assunto que muda: o autor pesquisa na web enquanto escreve. */
export function researchingLessonStatus(lessonId: string, language: Language = "pt"): string {
  const { before, after } = agentMessages[language].status.researchingLesson;
  return `${before}${lessonId}${after}`;
}

export function buildingCourseStatus(language: Language = "pt"): string {
  return agentMessages[language].status.buildingCourse;
}

export function researchingStatus(language: Language = "pt"): string {
  return agentMessages[language].status.researching;
}

/**
 * Traduz só o status ao vivo enviado pela IA para a resposta do chat. O agente continua emitindo o texto canônico
 * em português; o arquivo da conversa não guarda status.
 */
export function localizeChatStatus(text: string, language: Language): string {
  if (language === "pt") return text;
  for (const [key, build] of [["writingLesson", writingLessonStatus], ["researchingLesson", researchingLessonStatus]] as const) {
    const { before, after } = agentMessages.pt.status[key];
    if (!text.startsWith(before) || !text.endsWith(after)) continue;
    const lessonId = text.slice(before.length, text.length - after.length);
    if (lessonId) return build(lessonId, language);
  }
  if (text === agentMessages.pt.status.buildingCourse) return buildingCourseStatus(language);
  if (text === agentMessages.pt.status.researching) return researchingStatus(language);
  return text;
}

/** Traduz só a ação enviada à tela; o título de curso/aula ou guardado continua como veio do conteúdo. */
export function localizeAgentAction(action: AgentAction, language: Language): AgentAction {
  if (language === "pt") return action;
  const ptActions = agentMessages.pt.actions;
  const enActions = agentMessages[language].actions;
  let label = action.label;
  if (action.target === "plan" && (action.verb === "created" || action.verb === "changed") && label === ptActions.studyPlan) {
    label = enActions.studyPlan;
  } else if (action.target === "profile" && (action.verb === "created" || action.verb === "changed") && label === ptActions.profile) {
    label = enActions.profile;
  }
  let detail = action.detail;
  if (detail !== undefined && action.target === "saved") {
    if (action.verb === "saved" && detail === ptActions.noSubject) detail = enActions.noSubject;
    else if (action.verb === "resolved" && detail === ptActions.becameLesson) detail = enActions.becameLesson;
    else if (action.verb === "resolved" && detail === ptActions.becameCourse) detail = enActions.becameCourse;
  }
  return { ...action, label, ...(action.detail !== undefined ? { detail } : {}) };
}
