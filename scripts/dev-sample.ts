import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { addDays, assessmentDaySchema, assessmentId, combineScore, emptyReviewState, parseLessonMarkdown, progressSchema, seedCards, toLocalDate } from "@tino/core";

const root = join(import.meta.dirname, "..");
const fixture = join(root, "packages/evals/fixtures/vaults/steady-learner");
const vault = join(root, ".cache/vault-exemplo");
const courseId = "sistemas-distribuidos";

// Recria o vault do zero a cada execução
await rm(vault, { recursive: true, force: true });
await mkdir(vault, { recursive: true });
for (const name of ["cursos", "perfil.md", "plano.md"]) {
  await cp(join(fixture, name), join(vault, name), { recursive: true });
}
// O exemplo tem o COURSE.md com conceitos e a aula de replicação com cartões.
await cp(join(root, "scripts/sample-vault"), vault, { recursive: true });

// A fixture não tem answerLabel; sem ele o exercício não mostra o campo de texto. A troca é só na cópia
for (const lesson of ["02-consistencia.md", "03-filas.md"]) {
  const file = join(vault, "cursos", courseId, lesson);
  const source = await readFile(file, "utf8");
  const updated = source.replace("\n  rubric:\n", "\n  answerLabel: Por quê?\n  rubric:\n");
  if (updated === source) throw new Error(`${lesson}: não achei "rubric:" para acrescentar o answerLabel`);
  await writeFile(file, updated);
}

// Datas relativas a hoje, para o histórico nunca ficar no futuro nem fora da janela de 60 dias
const today = toLocalDate(new Date());
const at = (daysAgo: number) => `${addDays(today, -daysAgo)}T10:00:00-03:00`;

// Mantém um exemplo de revisão disponível, além da próxima aula do plano.
const reviewLessonId = "04-replicacao";
const reviewLesson = parseLessonMarkdown(reviewLessonId, await readFile(join(vault, "cursos", courseId, reviewLessonId + ".md"), "utf8"));
if (!reviewLesson.ok) throw new Error(reviewLesson.error.message);
const review = seedCards(emptyReviewState(), reviewLesson.value, courseId, null, new Date(at(2)));
await writeFile(join(vault, "revisao.json"), JSON.stringify(review, null, 2) + "\n");

const progress = progressSchema.parse({
  version: 1,
  lessons: {
    [`${courseId}/01-intro`]: { completedAt: at(12) },
    [`${courseId}/02-consistencia`]: { completedAt: at(8) },
    [`${courseId}/03-filas`]: { completedAt: at(4) },
  },
});
await writeFile(join(vault, "progresso.json"), JSON.stringify(progress, null, 2) + "\n");

const durabilidade = { id: "confunde-durabilidade-com-leitura", label: "Confunde durabilidade com ler a própria escrita", source: "opcao" } as const;
const idempotencia = { id: "esquece-chave-de-idempotencia", label: "Esquece a chave de idempotência no consumidor", source: "opcao" } as const;

// A aula mostra a avaliação mais antiga do exercício; a das aulas 02 e 03 ganha texto, critério parcial e pergunta
const semBuraco = {
  text: "A réplica ainda não recebeu a escrita, então o dado é durável mas antigo.",
  criteria: [
    {
      criterion: "Justifica a escolha em uma frase",
      verdict: "parcial",
      evidence: "então o dado é durável mas antigo",
      justification: "Explica o atraso da réplica, mas trata durável como se garantisse a leitura.",
    },
  ],
  followUp: {
    steps: [
      { quote: "A réplica ainda não recebeu a escrita" },
      { quote: "então o dado é durável mas antigo", gap: "durável é não perder a escrita, não conseguir lê-la de volta" },
    ],
    question: "Se o dado é durável, por que o usuário não o vê ao recarregar?",
  },
};

const comResposta = {
  text: "A fila guarda a mensagem, então a entrega está garantida e o consumidor processa uma vez só.",
  criteria: [
    {
      criterion: "Justifica a escolha em uma frase",
      verdict: "parcial",
      evidence: "A fila guarda a mensagem",
      justification: "Acerta que a fila guarda a mensagem, mas não trata a reentrega.",
    },
  ],
  followUp: {
    steps: [
      { quote: "A fila guarda a mensagem" },
      { quote: "então a entrega está garantida", gap: "guardar não impede a reentrega" },
      { quote: "o consumidor processa uma vez só" },
    ],
    question: "O que acontece se o consumidor cair depois de processar e antes de confirmar?",
    reply: {
      text: "A fila entrega de novo e ele cobra duas vezes; precisa reconhecer a mensagem repetida.",
      answeredAt: `${addDays(today, -15)}T10:03:00-03:00`,
      verdict: "fechou",
    },
  },
};

type Sample = {
  lessonId: string;
  daysAgo: number;
  chosen: number;
  expected: number;
  mistake: typeof durabilidade | typeof idempotencia | null;
  confidence: string;
  text?: string;
  criteria?: object[];
  followUp?: object;
};

const samples: Sample[] = [
  { lessonId: "02-consistencia", daysAgo: 2, chosen: 2, expected: 1, mistake: durabilidade, confidence: "certeza" },
  { lessonId: "02-consistencia", daysAgo: 9, chosen: 2, expected: 1, mistake: durabilidade, confidence: "certeza" },
  { lessonId: "02-consistencia", daysAgo: 21, chosen: 2, expected: 1, mistake: durabilidade, confidence: "acho", ...semBuraco },
  { lessonId: "03-filas", daysAgo: 5, chosen: 1, expected: 2, mistake: idempotencia, confidence: "certeza" },
  { lessonId: "03-filas", daysAgo: 15, chosen: 1, expected: 2, mistake: idempotencia, confidence: "chute", ...comResposta },
  { lessonId: "01-intro", daysAgo: 11, chosen: 2, expected: 2, mistake: null, confidence: "certeza" },
  { lessonId: "01-intro", daysAgo: 6, chosen: 2, expected: 2, mistake: null, confidence: "acho" },
  { lessonId: "01-intro", daysAgo: 3, chosen: 2, expected: 2, mistake: null, confidence: "chute" },
];

const days = new Map<string, unknown[]>();
for (const s of samples) {
  const date = addDays(today, -s.daysAgo);
  const answeredAt = at(s.daysAgo);
  const item = { target: "exercise", courseId, lessonId: s.lessonId } as const;
  const correct = s.chosen === s.expected;
  const assessment = {
    id: assessmentId(item, answeredAt),
    item,
    answer: { option: s.chosen, text: s.text ?? "", confidence: s.confidence },
    answeredAt,
    elapsedMs: null,
    status: "corrigida",
    score: s.followUp ? combineScore(false, 50) : correct ? 100 : 0,
    option: { chosen: s.chosen, expected: s.expected, correct },
    criteria: s.criteria ?? [],
    gradedBy: s.followUp ? { by: "grader", model: "sample", runId: "sample-run" } : { by: "core" },
    gradedAt: answeredAt,
    ...(s.mistake ? { mistake: s.mistake } : {}),
    ...(s.followUp ? { followUp: s.followUp } : {}),
  };
  days.set(date, [...(days.get(date) ?? []), assessment]);
}

await mkdir(join(vault, "avaliacoes"), { recursive: true });
for (const [date, assessments] of days) {
  const day = assessmentDaySchema.parse({ version: 1, date, assessments });
  await writeFile(join(vault, "avaliacoes", `${date}.json`), JSON.stringify(day, null, 2) + "\n");
}

console.log(`Vault de exemplo em ${vault} (${samples.length} avaliações)`);
