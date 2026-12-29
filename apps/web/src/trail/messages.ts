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
  needs: "precisa de:",
  balloon: "Começar",
  reviewSuffix: "revisar",
  // Os nomes lidos juntam partes da interface com o conteúdo, cada uma com o seu idioma (card 397).
  trailOf: "Trilha de",
  unit: (index: number) => `Unidade ${index}:`,
  unitFirm: (firm: number, total: number) => `${firm} de ${total} firmes`,
  unitEyebrow: "UNIDADE",
  firmOf: (firm: number, total: number) => `${firm} de ${total}`,
  locked: "trancado",
  nodeState: (state: TrailNodeState, next: boolean): string => {
    if (next) return state === "fragil" ? "revisar, próximo passo" : "próximo passo";
    if (state === "firme") return "firme";
    if (state === "fragil") return "revisar";
    if (state === "andamento") return "em andamento";
    return "";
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
  needs: "needs:",
  balloon: "Start",
  reviewSuffix: "review",
  trailOf: "Learning path for",
  unit: (index) => `Unit ${index}:`,
  unitFirm: (firm, total) => `${firm} of ${total} solid`,
  unitEyebrow: "UNIT",
  firmOf: (firm, total) => `${firm} of ${total}`,
  locked: "locked",
  nodeState: (state, next) => {
    if (next) return state === "fragil" ? "review, next step" : "next step";
    if (state === "firme") return "solid";
    if (state === "fragil") return "review";
    if (state === "andamento") return "in progress";
    return "";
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
