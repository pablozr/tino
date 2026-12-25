import type { TrailNodeState } from "@tino/core";

const pt = {
  title: "Trilha",
  backToStudy: "Voltar ao estudo",
  notFoundAction: "Voltar ao Hoje",
  notFoundText: "A trilha mostra os conceitos de um estudo. Este estudo não foi encontrado.",
  loadError: "Não foi possível abrir a trilha.",
  loading: "Abrindo a trilha…",
  mapLabel: "Mapa do estudo",
  noMap: "Este estudo ainda não tem mapa de conceitos. O orientador pode montar um a partir do plano e das aulas.",
  building: "Montando o mapa. Isso leva de 30 segundos a 2 minutos.",
  buildError: "Não foi possível montar o mapa.",
  retry: "Tentar de novo",
  buildMap: "Montar o mapa",
  partialLabel: "Mapa incompleto",
  partialText: "Algumas aulas ainda estão fora do mapa.",
  lockedHint: (label: string, missing: string) => `${label} precisa de: ${missing}`,
  balloon: "Começar",
  request: "Pedir aula",
  reviewSuffix: "revisar",
  unit: (index: number) => `Aula ${index}`,
  nextStep: "Próximo passo",
  toReview: (count: number) => `${count} para revisar`,
  review: "Revisar",
  openLesson: "Abrir a aula",
  notWritten: "O orientador ainda não escreveu esta aula.",
  needs: (missing: string) => `Precisa de: ${missing}`,
  states: { firme: "firme", fragil: "revisar", andamento: "em andamento", liberado: "a estudar", trancado: "trancado" },
  trailLabel: (title: string) => `Trilha de ${title}`,
  unitLabel: (index: number, title: string, firm: number, total: number) =>
    `Unidade ${index}: ${title}, ${firm} de ${total} firmes`,
  unitEyebrow: "UNIDADE",
  firmOf: (firm: number, total: number) => `${firm} de ${total} ${total === 1 ? "firme" : "firmes"}`,
  locked: (label: string) => `${label}, trancado`,
  spoken: (label: string, state: TrailNodeState, next: boolean) => {
    if (next) return state === "fragil" ? `${label}, revisar, próximo passo` : `${label}, próximo passo`;
    if (state === "firme") return `${label}, firme`;
    if (state === "fragil") return `${label}, revisar`;
    if (state === "andamento") return `${label}, em andamento`;
    return label;
  },
  calibrationLabel: "Certeza x acerto",
  calibrationTitle: "Certeza x acerto",
  calibrationWindow: (days: number) => `últimos ${days} dias`,
  confidence: { chute: "Chutando", acho: "Acho que sei", certeza: "Tenho certeza" },
  rate: (percent: number, right: number, graded: number) => `acerta ${percent}% (${right} de ${graded})`,
  overconfident: "Tinha certeza e errou",
  times: (count: number) => count === 1 ? "1 vez" : `${count} vezes`,
  mistakesLabel: "Erros frequentes",
  mistakesTitle: "Erros frequentes",
  mistakesWindow: "últimos 60 dias",
};

const en: typeof pt = {
  title: "Learning path",
  backToStudy: "Back to course",
  notFoundAction: "Back to Today",
  notFoundText: "The learning path shows the concepts of a course. This course was not found.",
  loadError: "Couldn't open the learning path.",
  loading: "Opening the learning path…",
  mapLabel: "Course map",
  noMap: "This course does not have a concept map yet. The tutor can build one from the plan and the lessons.",
  building: "Building the map. This takes 30 seconds to 2 minutes.",
  buildError: "Couldn't build the map.",
  retry: "Try again",
  buildMap: "Build the map",
  partialLabel: "Incomplete map",
  partialText: "Some lessons are still missing from the map.",
  lockedHint: (label, missing) => `${label} needs: ${missing}`,
  balloon: "Start",
  request: "Request",
  reviewSuffix: "review",
  unit: (index) => `Lesson ${index}`,
  nextStep: "Next step",
  toReview: (count) => `${count} to review`,
  review: "Review",
  openLesson: "Open lesson",
  notWritten: "The tutor hasn't written this lesson yet.",
  needs: (missing) => `Needs: ${missing}`,
  states: { firme: "solid", fragil: "review", andamento: "in progress", liberado: "to study", trancado: "locked" },
  trailLabel: (title) => `Learning path for ${title}`,
  unitLabel: (index, title, firm, total) => `Unit ${index}: ${title}, ${firm} of ${total} solid`,
  unitEyebrow: "UNIT",
  firmOf: (firm, total) => `${firm} of ${total} solid`,
  locked: (label) => `${label}, locked`,
  spoken: (label, state, next) => {
    if (next) return state === "fragil" ? `${label}, review, next step` : `${label}, next step`;
    if (state === "firme") return `${label}, solid`;
    if (state === "fragil") return `${label}, review`;
    if (state === "andamento") return `${label}, in progress`;
    return label;
  },
  calibrationLabel: "Confidence x accuracy",
  calibrationTitle: "Confidence x accuracy",
  calibrationWindow: (days) => `last ${days} days`,
  confidence: { chute: "Guessing", acho: "I think I know", certeza: "I'm sure" },
  rate: (percent, right, graded) => `${percent}% correct (${right} of ${graded})`,
  overconfident: "Sure and wrong",
  times: (count) => count === 1 ? "1 time" : `${count} times`,
  mistakesLabel: "Frequent mistakes",
  mistakesTitle: "Frequent mistakes",
  mistakesWindow: "last 60 days",
};

export const trailMessages = { pt, en };
