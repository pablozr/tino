const pt = {
  title: "Estudo",
  openingTitle: "Por onde seguimos?",
  suggestions: ["Escreva a próxima aula.", "Faça três perguntas sobre o que já estudei.", "Explique de outro jeito: "],
  opening: "Esta é a conversa do estudo. Ainda não há mensagens aqui. Pergunte sobre as aulas ou peça a próxima.",
  notFoundAction: "Voltar ao Hoje",
  notFoundText: "Estudo não encontrado. Este link não corresponde a nenhum estudo da pasta dos estudos.",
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
  title: "Course",
  openingTitle: "Where do we go next?",
  suggestions: ["Write the next lesson.", "Ask me three questions about what I have studied.", "Explain in another way: "],
  opening: "This is the course conversation. There are no messages here yet. Ask about the lessons or request the next one.",
  notFoundAction: "Back to Today",
  notFoundText: "Course not found. This link does not match any course in the courses folder.",
  loadError: "Couldn't open the course.",
  loading: "Opening the course…",
  placeholder: "Ask about the lessons or request the next one",
  lessons: "Lessons",
  trail: "Learning path",
  progress: (done, total) => `${done} of ${total}`,
  emptyPlan: "There are no lessons in the plan yet. Ask the tutor for the first lesson of this course.",
  writeRequest: "Write request",
  planned: "planned",
};

export const studyMessages = { pt, en };
