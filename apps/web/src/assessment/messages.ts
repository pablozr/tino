const pt = {
  confidence: {
    group: "Quanta certeza você tem?",
    labels: {
      chute: "Chutando",
      acho: "Acho que sei",
      certeza: "Tenho certeza",
    },
  },
  graded: {
    answerLabel: "Sua resposta · os trechos marcados são a evidência que o avaliador usou",
    criteria: "Critérios",
    verdict: {
      atendido: "Atendido",
      parcial: "Parcial",
      nao_atendido: "Não atendido",
    },
    noEvidence: "Sem trecho na resposta",
  },
};

const en: typeof pt = {
  confidence: {
    group: "How sure are you?",
    labels: {
      chute: "Guessing",
      acho: "I think I know",
      certeza: "I'm sure",
    },
  },
  graded: {
    answerLabel: "Your answer · highlighted passages are the evidence the grader used",
    criteria: "Criteria",
    verdict: {
      atendido: "Met",
      parcial: "Partial",
      nao_atendido: "Not met",
    },
    noEvidence: "No passage in the answer",
  },
};

export const assessmentMessages = { pt, en };
