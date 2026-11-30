import type { Lesson } from "./lesson.types.ts";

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
