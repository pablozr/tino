import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { markLessonDone, newReviewCard } from "@tino/core";
import type { Routine, TodaySession, VaultPort } from "@tino/core";
import { createFileVault } from "@tino/vault";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createEnsureToday } from "./ensure-today.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

const now = () => new Date(2026, 10, 30, 12, 0, 0);
const fiveCards = Array.from({ length: 5 }, (_, n) => `  - id: c${n + 1}\n    kind: texto\n    prompt: Pergunta ${n + 1}?\n    rubric:\n      criteria:\n        - Responde`).join("\n");

const ensureAt = (vault: VaultPort, at: () => Date = now) => createEnsureToday({ vault, now: at, serialize: createSerialQueue() }).ensure();

/** Escreve as aulas 02 a 05 do curso de exemplo, com 10 minutos cada uma. */
async function writeLessons(root: string) {
  const dir = join(root, "cursos", "exemplo");
  const course = await readFile(join(dir, "COURSE.md"), "utf-8");
  await writeFile(join(dir, "COURSE.md"), course.replace(/(\n {2}- id: 03-terceira[\s\S]*?)(\n---)/, "$1\n  - id: 04-quarta\n    title: Quarta\n    minutes: 10\n  - id: 05-quinta\n    title: Quinta\n    minutes: 10$2"));
  const second = await readFile(join(dir, "02-segunda.md"), "utf-8");
  for (const id of ["03-terceira", "04-quarta", "05-quinta"]) await writeFile(join(dir, `${id}.md`), second);
}

const lessonIds = (session: TodaySession | null) => session?.items.flatMap((item) => (item.kind === "lesson" ? [item.lessonRef.lessonId] : []));
// 30/11/2026 é segunda-feira.
const routine = (weekday: number, minutes: number): Routine => ({ version: 1, days: [{ weekday, cue: null, time: null, minutes }], slack: 0, closedWeek: null });

describe("createEnsureToday", () => {
  it("monta a sessão pelas regras, com a revisão antes da aula, e não a refaz", async () => {
    const { vault } = await vaults.make();
    const ensureToday = createEnsureToday({ vault, now, serialize: createSerialQueue() });
    const writeToday = vi.spyOn(vault, "writeToday");
    await Promise.all([ensureToday.ensure(), ensureToday.ensure()]);
    await ensureToday.ensure();

    expect(await vault.readToday()).toMatchObject({
      source: "fallback",
      rationale: "Sessão montada pelo app: revisão do dia e a próxima aula de Curso de exemplo.",
      notice: null,
      generation: { state: "skipped" },
      items: [{ id: "review-exemplo-01-primeira" }, { id: "lesson-1" }],
    });
    expect(writeToday).toHaveBeenCalledOnce();
  });

  it("curso arquivado fica fora da sessão nova e volta ao desarquivar, com a revisão intacta", async () => {
    const { vault } = await vaults.make();
    await vault.writeStudies({ version: 1, archived: ["exemplo"] });
    await ensureAt(vault);
    expect(await vault.readToday()).toBeNull();
    const scheduled = (await vault.readReviewState()).cards;
    expect(Object.keys(scheduled)).not.toHaveLength(0);

    await vault.writeStudies({ version: 1, archived: [] });
    await ensureAt(vault);
    expect((await vault.readToday())?.items.map(({ id }) => id)).toEqual(["review-exemplo-01-primeira", "lesson-1"]);
    expect((await vault.readReviewState()).cards).toEqual(scheduled);
  });

  it("a sessão que o orientador montou hoje continua valendo", async () => {
    const { vault } = await vaults.make();
    await ensureAt(vault);
    const session = (await vault.readToday())!;
    const agent: TodaySession = { ...session, source: "agent", rationale: "Revisar e avançar.", generation: { state: "done", attemptedAt: now().toISOString(), finishedAt: now().toISOString(), errorKind: null } };
    await vault.writeToday(agent);
    await ensureAt(vault);
    expect(await vault.readToday()).toEqual(agent);
  });

  it("sessão de hoje que ficou esperando o orientador é liberada, sem perder o que já foi feito", async () => {
    const { vault } = await vaults.make();
    await ensureAt(vault);
    const session = (await vault.readToday())!;
    const items = session.items.map((item, n) => (n === 0 ? { ...item, status: "done" as const } : item));
    await vault.writeToday({ ...session, items, generation: { state: "running", attemptedAt: now().toISOString(), finishedAt: null, errorKind: null } });
    await ensureAt(vault);
    expect(await vault.readToday()).toEqual({ ...session, items });
  });

  it("dia que abriu vazio é montado quando a primeira aula aparece", async () => {
    const { vault, root } = await vaults.make();
    const courses = join(root, "cursos");
    await rename(courses, join(root, "guardados"));
    await ensureAt(vault);
    expect(await vault.readToday()).toBeNull();
    await rename(join(root, "guardados"), courses);
    await ensureAt(vault);
    expect(lessonIds(await vault.readToday())).toEqual(["02-segunda"]);
  });

  it("com a pasta vazia, não grava nada", async () => {
    const root = await mkdtemp(join(tmpdir(), "tino-vazio-"));
    try {
      await ensureAt(createFileVault({ root }));
      expect(await readdir(root)).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  describe("minutos do dia", () => {
    it.each([
      ["sem rotina, valem os minutos do plano", null, ["02-segunda", "03-terceira"]],
      ["em dia de estudo, valem os da rotina", routine(1, 35), ["02-segunda", "03-terceira", "04-quarta"]],
      ["rotina curta traz uma aula só", routine(1, 10), ["02-segunda"]],
      ["em dia livre, só a próxima aula", routine(3, 90), ["02-segunda"]],
    ] as const)("%s", async (_name, stored, expected) => {
      const { vault, root } = await vaults.make();
      await writeLessons(root);
      await vault.writePlan({ ...(await vault.readPlan())!, dailyMinutes: 25 });
      if (stored) await vault.writeRoutine(stored, null);
      await ensureAt(vault);
      expect(lessonIds(await vault.readToday())).toEqual(expected);
    });

    it("rotina inválida vale como sem rotina", async () => {
      const { vault, root } = await vaults.make();
      await writeLessons(root);
      await vault.writePlan({ ...(await vault.readPlan())!, dailyMinutes: 25 });
      await writeFile(join(root, "rotina.json"), "{ quebrado");
      await ensureAt(vault);
      expect(lessonIds(await vault.readToday())).toEqual(["02-segunda", "03-terceira"]);
    });
  });

  it("arquiva a sessão de outro dia e cria a de hoje", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, now: () => new Date(2026, 10, 29, 12), serialize: createSerialQueue() }).ensure();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();

    expect((await vault.readToday())?.date).toBe("2026-11-30");
    expect((await vault.listSessions("2026-11-29")).map((s) => s.date)).toContain("2026-11-29");
  });

  it("semeia os cartões das aulas concluídas e monta um item de revisão por aula", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();

    expect(Object.keys((await vault.readReviewState()).cards)).toEqual(["exemplo/01-primeira#check"]);
    const [review] = (await vault.readToday())!.items;
    expect(review).toMatchObject({
      id: "review-exemplo-01-primeira",
      kind: "review",
      title: "Revisão: Primeira",
      minutes: 2,
      status: "pending",
      cards: [{ id: "check", kind: "texto", prompt: "O que é Primeira?", status: "pending" }],
    });
  });

  it("ao montar o dia sem sessão, atualiza a seção de avaliações do perfil", async () => {
    const { vault } = await vaults.make();
    await vault.saveAssessment({
      id: "exemplo/01-primeira#exercise@fraca",
      item: { target: "exercise", courseId: "exemplo", lessonId: "01-primeira" },
      answer: { text: "x" },
      answeredAt: "2026-11-29T10:00:00.000Z",
      elapsedMs: null,
      status: "corrigida",
      score: 20,
      option: null,
      criteria: [],
      gradedBy: { by: "core" },
      gradedAt: "2026-11-29T10:00:00.000Z",
    });
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();

    expect((await vault.readProfile())!.body).toContain("### Frágeis\n- exemplo — domínio 20 (média 20, 1 avaliação)");
  });

  it("repara cartões presos ao montar o dia: nota corrigida é aplicada uma vez, sem avaliação libera e pendente fica", async () => {
    const { vault, root } = await vaults.make();
    const file = join(root, "cursos", "exemplo", "01-primeira.md");
    await writeFile(file, (await readFile(file, "utf-8")).replace("check:", `cards:\n${fiveCards}\ncheck:`));
    const gradedAt = "2026-11-20T10:00:00.000Z";
    const assessment = (cardId: string, status: "corrigida" | "pendente") => ({
      id: `av-${cardId}`,
      item: { target: "card" as const, courseId: "exemplo", lessonId: "01-primeira", cardId },
      answer: { text: "x", confidence: "acho" as const },
      answeredAt: gradedAt,
      elapsedMs: 1000,
      status,
      score: status === "corrigida" ? 100 : null,
      option: null,
      criteria: [],
      gradedBy: status === "corrigida" ? { by: "core" as const } : null,
      gradedAt: status === "corrigida" ? gradedAt : null,
    });
    await vault.saveAssessment(assessment("c1", "corrigida"));
    await vault.saveAssessment(assessment("c3", "pendente"));
    await vault.saveAssessment(assessment("c4", "corrigida"));
    const stuck = (cardId: string) => ({ ...newReviewCard("texto", new Date(2026, 10, 1)), pendingAssessmentId: `av-${cardId}` });
    const logged = { at: gradedAt, rating: 3, assessmentId: "av-c4" };
    await vault.writeReviewState({
      version: 1,
      cards: {
        "exemplo/01-primeira#c1": stuck("c1"),
        "exemplo/01-primeira#c2": stuck("c2"),
        "exemplo/01-primeira#c3": stuck("c3"),
        "exemplo/01-primeira#c4": { ...stuck("c4"), log: [logged] },
      },
    });

    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();

    const { cards } = await vault.readReviewState();
    expect(cards["exemplo/01-primeira#c1"]).toMatchObject({ pendingAssessmentId: null, log: [{ at: gradedAt, rating: 4, assessmentId: "av-c1" }] });
    expect(cards["exemplo/01-primeira#c2"]).toMatchObject({ pendingAssessmentId: null, log: [] });
    expect(cards["exemplo/01-primeira#c3"]).toMatchObject({ pendingAssessmentId: "av-c3", log: [] });
    expect(cards["exemplo/01-primeira#c4"]).toMatchObject({ pendingAssessmentId: null, log: [logged] });
    const [review] = (await vault.readToday())!.items;
    expect(review?.kind === "review" && review.cards.map((c) => c.id).sort()).toEqual(["c1", "c2", "c4"]);
  });

  it("com avaliações de uma versão mais nova do Tino, o cartão sem nota continua ligado à dele", async () => {
    const { vault, root } = await vaults.make();
    const text = JSON.stringify({ version: 2, date: "2026-11-20", assessments: [] });
    await mkdir(join(root, "avaliacoes"), { recursive: true });
    await writeFile(join(root, "avaliacoes", "2026-11-20.json"), text);
    const card = { ...newReviewCard("texto", new Date(2026, 10, 1)), pendingAssessmentId: "av-1" };
    await vault.writeReviewState({ version: 1, cards: { "exemplo/01-primeira#check": card } });
    await ensureAt(vault);
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#check"]?.pendingAssessmentId).toBe("av-1");
  });

  it("cartões órfãos (aula apagada ou cartão removido) não ocupam as vagas do dia e continuam no arquivo", async () => {
    const { vault } = await vaults.make();
    const old = newReviewCard("texto", new Date(2026, 9, 1));
    const orphans = Object.fromEntries([
      ...Array.from({ length: 9 }, (_, n) => [`apagado/01-primeira#c${n}`, old] as const),
      ["exemplo/01-primeira#removido", old] as const,
    ]);
    await vault.writeReviewState({ version: 1, cards: { ...orphans, "exemplo/01-primeira#check": newReviewCard("texto", new Date(2026, 10, 1)) } });

    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();

    const [review] = (await vault.readToday())!.items;
    expect(review).toMatchObject({ id: "review-exemplo-01-primeira", cards: [{ id: "check" }] });
    expect(Object.keys((await vault.readReviewState()).cards)).toHaveLength(11);
  });

  it("limita a revisão a 10 cartões por dia", async () => {
    const { vault, root } = await vaults.make();
    const first = await readFile(join(root, "cursos", "exemplo", "01-primeira.md"), "utf-8");
    const withCards = first.replace("check:", `cards:\n${fiveCards}\ncheck:`);
    for (const id of ["01-primeira", "02-segunda", "03-terceira"]) await writeFile(join(root, "cursos", "exemplo", `${id}.md`), withCards);
    let progress = await vault.readProgress();
    for (const lessonId of ["02-segunda", "03-terceira"]) progress = markLessonDone(progress, { courseId: "exemplo", lessonId }, "2026-11-03T20:00:00.000Z");
    await vault.writeProgress(progress);

    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();

    expect(Object.keys((await vault.readReviewState()).cards)).toHaveLength(15);
    const reviews = (await vault.readToday())!.items.filter((i) => i.kind === "review");
    expect(reviews.reduce((sum, i) => sum + (i.kind === "review" ? i.cards.length : 0), 0)).toBe(10);
    expect(reviews.every((i) => i.minutes === (i.kind === "review" ? i.cards.length * 2 : 0))).toBe(true);
  });

  it("a revisão põe na frente a aula-base do próximo passo e antecipa um cartão dela", async () => {
    const { vault, root } = await vaults.make();
    const dir = join(root, "cursos", "exemplo");
    const course = await readFile(join(dir, "COURSE.md"), "utf-8");
    await writeFile(
      join(dir, "COURSE.md"),
      course
        .replace("title: Primeira\n    minutes: 10", "title: Primeira\n    minutes: 10\n    concepts:\n      - id: a\n        label: A")
        .replace("title: Segunda\n    minutes: 10", "title: Segunda\n    minutes: 10\n    concepts:\n      - id: b\n        label: B\n        requires: [a]"),
    );
    const first = await readFile(join(dir, "01-primeira.md"), "utf-8");
    const withCards = first.replace("  - exemplo", "  - a").replace("check:", `cards:
${fiveCards}
check:`);
    await writeFile(join(dir, "01-primeira.md"), withCards);
    await writeFile(join(dir, "03-terceira.md"), withCards.replace("  - a", "  - c"));
    const second = await readFile(join(dir, "02-segunda.md"), "utf-8");
    await writeFile(join(dir, "02-segunda.md"), second.replace("  - exemplo", "  - b"));
    let progress = await vault.readProgress();
    progress = markLessonDone(progress, { courseId: "exemplo", lessonId: "01-primeira" }, "2026-11-29T20:00:00.000Z");
    progress = markLessonDone(progress, { courseId: "exemplo", lessonId: "03-terceira" }, "2026-11-03T20:00:00.000Z");
    await vault.writeProgress(progress);
    const dueAt = (iso: string) => {
      const card = newReviewCard("texto", new Date(2026, 10, 1));
      return { ...card, fsrs: { ...card.fsrs, due: iso } };
    };
    await vault.writeReviewState({
      version: 1,
      cards: {
        "exemplo/03-terceira#c1": dueAt("2026-11-10T12:00:00.000Z"),
        "exemplo/01-primeira#c1": dueAt("2026-11-25T12:00:00.000Z"),
        "exemplo/01-primeira#c2": dueAt(new Date(2026, 11, 1, 12).toISOString()),
        "exemplo/01-primeira#c3": dueAt(new Date(2026, 11, 5, 12).toISOString()),
      },
    });

    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();

    const reviews = (await vault.readToday())!.items.filter((i) => i.kind === "review");
    expect(reviews.map((i) => i.id)).toEqual(["review-exemplo-01-primeira", "review-exemplo-03-terceira"]);
    const baseCards = reviews[0]?.kind === "review" ? reviews[0].cards.map((c) => c.id) : [];
    expect(baseCards).toEqual(expect.arrayContaining(["c1", "c2"]));
    expect(baseCards).not.toContain("c3");
  });

  it("aula concluída sem check e sem cartões fica fora da revisão", async () => {
    const { vault, root } = await vaults.make();
    const first = await readFile(join(root, "cursos", "exemplo", "01-primeira.md"), "utf-8");
    await writeFile(join(root, "cursos", "exemplo", "01-primeira.md"), first.replace(/check:\n {2}question:.*\n {2}answer:.*\n/, ""));
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();

    expect((await vault.readReviewState()).cards).toEqual({});
    expect((await vault.readToday())!.items.map((i) => i.kind)).toEqual(["lesson"]);
  });

});
