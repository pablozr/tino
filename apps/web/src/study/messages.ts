const pt = {
  title: "Estudo",
  opening: "Esta é a conversa do estudo. Ainda não há mensagens aqui. Pergunte sobre as aulas ou peça a próxima.",
  notFoundAction: "Voltar ao Hoje",
  notFoundText: "Estudo não encontrado. Este link não corresponde a um estudo no seu cofre.",
  loadError: "Não foi possível abrir o estudo.",
  loading: "Abrindo o estudo…",
  placeholder: "Pergunte sobre as aulas ou peça a próxima",
  lessons: "Aulas",
  trail: "Trilha",
  progress: (done: number, total: number) => `${done} de ${total}`,
  emptyPlan: "Ainda não há aulas no plano. Peça ao orientador a primeira aula deste estudo.",
  writeRequest: "Escrever pedido",
  planned: "planejada",
};

const en: typeof pt = {
  title: "Study",
  opening: "This is the study conversation. There are no messages here yet. Ask about the lessons or request the next one.",
  notFoundAction: "Back to Today",
  notFoundText: "Study not found. This link does not match a study in your vault.",
  loadError: "Could not open the study.",
  loading: "Opening the study…",
  placeholder: "Ask about the lessons or request the next one",
  lessons: "Lessons",
  trail: "Trail",
  progress: (done, total) => `${done} of ${total}`,
  emptyPlan: "There are no lessons in the plan yet. Ask the tutor for the first lesson of this study.",
  writeRequest: "Write request",
  planned: "planned",
};

export const studyMessages = { pt, en };
