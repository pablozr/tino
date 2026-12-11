import { mkdir, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { addDays, applyRating, assessmentDaySchema, assessmentId, courseSchema, emptyReviewState, formatCourseMarkdown, formatLessonMarkdown, lessonRefKey, lessonSchema, newReviewCard, reviewCardKey, todaySessionSchema, toLocalDate } from "@tino/core";
import type { Assessment, Card, Course, LessonRef, Progress } from "@tino/core";
import { createFileVault } from "@tino/vault";

const largeVaultSize = { courses: 30, lessonsPerCourse: 20, cardsPerLesson: 5, historyDays: 365 };

const cards: Card[] = Array.from({ length: largeVaultSize.cardsPerLesson }, (_, i) => ({
  id: `cartao-${i + 1}`,
  kind: "texto",
  prompt: `Explique a decisão ${i + 1} para o consumidor fictício.`,
  rubric: { criteria: ["Identifica que a mesma mensagem pode chegar outra vez."] },
}));

export async function writeLargeVaultFixture(root: string, now: Date) {
  const vault = createFileVault({ root });
  const today = toLocalDate(now);
  const createdAt = addDays(today, -largeVaultSize.historyDays);
  const created = new Date(`${createdAt}T12:00:00`);
  const courseIds = Array.from({ length: largeVaultSize.courses }, (_, i) => `curso-${String(i + 1).padStart(2, "0")}`);
  const lessons: LessonRef[] = [];
  const completed: Progress["lessons"] = {};
  const review = emptyReviewState();

  for (const courseId of courseIds) {
    const outline: Course["outline"] = Array.from({ length: largeVaultSize.lessonsPerCourse }, (_, i) => {
      const n = String(i + 1).padStart(2, "0");
      const concept = i === 0 ? "idempotencia" : `${courseId}-conceito-${n}`;
      return {
        id: `${n}-fila`,
        title: `Fila ${n} do ${courseId}`,
        minutes: 15,
        concepts: [{ id: concept, label: `Entrega ${n}`, ...(i === 1 ? { requires: ["idempotencia"] } : {}) }],
      };
    });
    const course = courseSchema.parse({
      id: courseId, title: `Estudo fictício ${courseId}`, goal: "Estudar filas", createdAt,
      description: "Material gerado para medir desempenho.", outline,
    });
    const dir = join(root, "cursos", courseId);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "COURSE.md"), formatCourseMarkdown(course));
    for (const [i, item] of outline.entries()) {
      const ref = { courseId, lessonId: item.id };
      lessons.push(ref);
      if (i < 10) completed[lessonRefKey(ref)] = { completedAt: created.toISOString() };
      const lesson = lessonSchema.parse({
        id: item.id, title: item.title, minutes: item.minutes, concepts: item.concepts?.map((node) => node.id),
        summary: "Filas de entrega repetida", objective: "Aplicar deduplicação por identificador.",
        exercise: { kind: "explicar", prompt: "O que fazer quando uma mensagem chega duas vezes?", rubric: { criteria: ["Usa o identificador."] } },
        explanation: "A operação idempotente tolera mensagens repetidas. ".repeat(35).trim(),
        example: "Um consumidor fictício registra identificadores já processados.", cards,
      });
      await writeFile(join(dir, `${item.id}.md`), formatLessonMarkdown(lesson));
      for (const card of cards) review.cards[reviewCardKey(ref, card.id)] = applyRating(newReviewCard(card.kind, created), 3, created, null);
    }
  }

  await mkdir(join(root, "sessoes"));
  await mkdir(join(root, "avaliacoes"));
  const ref = lessons[0]!;
  for (let offset = largeVaultSize.historyDays; offset >= 0; offset--) {
    const date = addDays(today, -offset);
    const answeredAt = new Date(`${date}T12:00:00`).toISOString();
    const historicalRef = lessons[offset % lessons.length]!;
    const session = todaySessionSchema.parse({
      version: 1, date, source: "fallback", rationale: "Histórico fictício.", notice: null,
      generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
      items: offset === 0 ? [{
        id: "revisao-hoje", kind: "review", title: "Revisão fictícia", minutes: 15, status: "done", lessonRef: ref,
        cards: cards.map(({ id, prompt, kind }) => ({ id, prompt, kind, status: "answered" })),
      }] : [{
        id: "aula", kind: "lesson", title: "Aula fictícia", minutes: 15, status: "done", lessonRef: historicalRef,
      }],
    });
    if (offset === 0) await vault.writeToday(session);
    else await writeFile(join(root, "sessoes", `${date}.json`), JSON.stringify(session));

    const assessments: Assessment[] = Array.from({ length: 10 }, (_, i) => {
      const lessonRef = offset === 0 && i < cards.length ? ref : lessons[(offset * 10 + i) % lessons.length]!;
      const item = { ...lessonRef, target: "card" as const, cardId: cards[i % cards.length]!.id };
      const at = new Date(Date.parse(answeredAt) + i * 1000).toISOString();
      return {
        id: assessmentId(item, at), item, answeredAt: at, elapsedMs: 10000,
        answer: { text: "Usaria o id da mensagem." }, status: "corrigida", score: 80,
        option: null, criteria: [], gradedBy: { by: "core" }, gradedAt: at,
      };
    });
    await writeFile(join(root, "avaliacoes", `${date}.json`), JSON.stringify(assessmentDaySchema.parse({ version: 1, date, assessments })));
  }
  await vault.writeProfile({ updatedAt: today, body: "Estudante fictício." });
  await vault.writePlan({ currentCourse: ref.courseId, dailyMinutes: 30, startedOn: createdAt, weeks: 52, body: "Plano fictício." });
  await vault.writeProgress({ version: 1, lessons: completed });
  await vault.writeReviewState(review);

  // Arquivos da fixture representam um cofre antigo e estável, para medir a reutilização de hashes.
  const stable = new Date(now.getTime() - 60_000);
  for (const { path } of await vault.manifest()) await utimes(join(root, path), stable, stable);
  return { vault, ref, counts: { courses: courseIds.length, lessons: lessons.length, cards: Object.keys(review.cards).length, historyDays: largeVaultSize.historyDays } };
}
