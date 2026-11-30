import type { Card, Lesson } from "./lesson.types.ts";

export function sampleCards(): Card[] {
  return [
    {
      id: "entrega",
      kind: "selecao",
      prompt: "Qual garantia a fila oferece?",
      options: ["Exatamente uma entrega", "Pelo menos uma entrega", "No máximo uma entrega"],
      rubric: { expectedOption: 2, criteria: ["Escolhe pelo menos uma entrega"] },
    },
    { id: "chave", kind: "texto", prompt: "Cartão de texto: para que serve a chave de idempotência?", rubric: { criteria: ["Evita efeito duplicado"] } },
    { id: "estado", kind: "texto", prompt: "O que muda no estado ao reprocessar?", rubric: { criteria: ["Nada muda"] } },
  ];
}

export function sampleLesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: "03-filas",
    title: "Filas e idempotência",
    summary: "por que reprocessar não pode cobrar duas vezes",
    objective: "Escolher uma estratégia de entrega segura para consumidores de fila.",
    prerequisites: ["02-consistencia"],
    minutes: 15,
    exercise: {
      kind: "decidir",
      prompt: "Um serviço de pagamentos recebe a mesma mensagem duas vezes. O que você coloca no consumidor?",
      options: ["Nada, a fila garante entrega única", "Uma chave de idempotência", "Um lock global"],
      answerLabel: "Por quê, em uma frase",
      rubric: {
        expectedOption: 2,
        criteria: ["Cita reentrega", "Liga a chave ao efeito colateral"],
        explanation: "A fila garante pelo menos uma entrega.",
      },
    },
    check: {
      question: "O que torna um consumidor idempotente?",
      answer: "Aplicar a mesma mensagem duas vezes deixa o sistema no mesmo estado.",
    },
    explanation: "Texto da explicação.\n\n### Entrega ao menos uma vez\n\nDetalhe.\n\n### Chaves de idempotência\n\nOutro detalhe.",
    example: "Um exemplo com `código`.",
    ...overrides,
  };
}
