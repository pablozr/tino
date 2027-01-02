import type { Card, Lesson, LessonStep } from "./lesson.types.ts";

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

export function sampleSteps(): LessonStep[] {
  return [
    {
      id: "aviso-perdido",
      title: "O aviso que se perde",
      prediction: {
        question: "O consumidor cobrou R$ 80 e caiu antes de avisar a fila. O que a fila faz?",
        options: [
          { text: "Entrega a mensagem de novo", correct: true },
          { text: "Descarta a mensagem", correct: false },
          { text: "Desfaz a cobrança", correct: false },
        ],
      },
      text: "A fila entrega de novo: sem o aviso, ela não distingue queda antes e depois da cobrança.\n\n### Por que não dá para saber\n\nOs dois casos parecem iguais para ela.",
      check: {
        question: "O aviso chegou, mas a cobrança falhou antes dele. O que acontece?",
        options: [
          { text: "A fila reentrega", correct: false, repair: "A fila só reentrega sem aviso; aqui ele chegou." },
          { text: "A cobrança se perde", correct: true },
          { text: "A fila cobra sozinha", correct: false, repair: "A fila só guarda mensagens; quem cobra é o consumidor." },
        ],
        why: "Com o aviso, a fila apaga a mensagem e ninguém tenta de novo.",
      },
      secondCase: {
        question: "Um e-mail saiu e o processo caiu antes do aviso. O que o cliente vê?",
        options: [
          { text: "Nenhum e-mail", correct: false, repair: "O envio já tinha acontecido antes da queda." },
          { text: "Um e-mail, sempre", correct: false, repair: "Sem aviso há nova entrega, e o envio se repete." },
          { text: "Talvez dois e-mails", correct: true },
        ],
        why: "É a mesma janela: o efeito aconteceu e o aviso não.",
      },
    },
    {
      id: "chave",
      title: "A chave que reconhece a repetição",
      text: "A chave dá ao consumidor a memória que falta à fila.",
      check: {
        question: "Duas compras iguais usam a mesma chave. O que acontece?",
        options: [
          { text: "A segunda é ignorada", correct: true },
          { text: "As duas são cobradas", correct: false, repair: "Para o consumidor, mesma chave é a mesma compra." },
          { text: "A fila recusa a segunda", correct: false, repair: "Quem compara chaves é o consumidor, não a fila." },
        ],
        why: "A chave define o que conta como repetição.",
      },
      secondCase: {
        question: "A chave é gerada a cada tentativa. O que acontece na reentrega?",
        options: [
          { text: "Cobra de novo", correct: true },
          { text: "Ignora a repetição", correct: false, repair: "Uma chave nova nunca foi vista, então não há repetição a reconhecer." },
          { text: "Falha na gravação", correct: false, repair: "A gravação aceita a chave nova sem conflito." },
        ],
        why: "A chave precisa nascer com a compra, não com a tentativa.",
      },
    },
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
