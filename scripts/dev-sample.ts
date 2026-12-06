import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { addDays, assessmentDaySchema, assessmentId, progressSchema, toLocalDate } from "@tino/core";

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
// O COURSE.md com conceitos substitui o da fixture
await cp(join(root, "scripts/sample-vault"), vault, { recursive: true });

// Datas relativas a hoje, para o histórico nunca ficar no futuro nem fora da janela de 60 dias
const today = toLocalDate(new Date());
const at = (daysAgo: number) => `${addDays(today, -daysAgo)}T10:00:00-03:00`;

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

const samples = [
  { lessonId: "02-consistencia", daysAgo: 2, chosen: 2, expected: 1, mistake: durabilidade, confidence: "certeza" },
  { lessonId: "02-consistencia", daysAgo: 9, chosen: 2, expected: 1, mistake: durabilidade, confidence: "certeza" },
  { lessonId: "02-consistencia", daysAgo: 21, chosen: 2, expected: 1, mistake: durabilidade, confidence: "acho" },
  { lessonId: "03-filas", daysAgo: 5, chosen: 1, expected: 2, mistake: idempotencia, confidence: "certeza" },
  { lessonId: "03-filas", daysAgo: 15, chosen: 1, expected: 2, mistake: idempotencia, confidence: "chute" },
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
    answer: { option: s.chosen, text: "", confidence: s.confidence },
    answeredAt,
    elapsedMs: null,
    status: "corrigida",
    score: correct ? 100 : 0,
    option: { chosen: s.chosen, expected: s.expected, correct },
    criteria: [],
    gradedBy: { by: "core" },
    gradedAt: answeredAt,
    ...(s.mistake ? { mistake: s.mistake } : {}),
  };
  days.set(date, [...(days.get(date) ?? []), assessment]);
}

await mkdir(join(vault, "avaliacoes"), { recursive: true });
for (const [date, assessments] of days) {
  const day = assessmentDaySchema.parse({ version: 1, date, assessments });
  await writeFile(join(vault, "avaliacoes", `${date}.json`), JSON.stringify(day, null, 2) + "\n");
}

console.log(`Vault de exemplo em ${vault} (${samples.length} avaliações)`);
