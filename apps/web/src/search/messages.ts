const pt = {
  label: "Buscar ou ir para",
  placeholder: "Buscar estudo, aula ou tela",
  empty: "Nada com esse nome nos seus estudos.",
  results: (count: number) => `${count} ${count === 1 ? "resultado" : "resultados"}`,
  groups: { screens: "Ir para", studies: "Estudos", lessons: "Aulas", actions: "Ações" },
  trail: (title: string) => `Trilha de ${title}`,
  lessonOf: (number: number, course: string) => `Aula ${number} de ${course}`,
  progress: (done: number, total: number) => `${done} de ${total}`,
  light: "Usar o tema claro",
  dark: "Usar o tema escuro",
  ask: (query: string) => `Perguntar ao Tino: “${query}”`,
  hints: { move: "escolher", open: "abrir", close: "fechar" },
};

const en: typeof pt = {
  label: "Search or go to",
  placeholder: "Search studies, lessons or screens",
  empty: "Nothing with that name in your studies.",
  results: (count) => `${count} ${count === 1 ? "result" : "results"}`,
  groups: { screens: "Go to", studies: "Studies", lessons: "Lessons", actions: "Actions" },
  trail: (title) => `${title} trail`,
  lessonOf: (number, course) => `Lesson ${number} of ${course}`,
  progress: (done, total) => `${done} of ${total}`,
  light: "Use the light theme",
  dark: "Use the dark theme",
  ask: (query) => `Ask Tino: “${query}”`,
  hints: { move: "choose", open: "open", close: "close" },
};

export const searchMessages = { pt, en };
