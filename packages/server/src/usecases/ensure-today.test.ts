import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { markLessonDone, newReviewCard } from "@tino/core";
import type { SessionDraft, TutorErrorKind } from "@tino/core";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, describe, expect, it } from "vitest";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { answerCard } from "./answer-card.ts";
import { createEnsureToday } from "./ensure-today.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

const now = () => new Date(2026, 10, 30, 12, 0, 0);
const goodDraft: SessionDraft = {
  rationale: "Revisar e avançar.",
  items: [{ kind: "lesson", lessonRef: { courseId: "exemplo", lessonId: "02-segunda" } }],
};

/** Orientador que segura a resposta até `release()`, para agir enquanto a geração está em andamento. */
function gatedTutor(session: SessionDraft | { error: TutorErrorKind }) {
  const scripted = createScriptedTutor({ session });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let markCalled!: () => void;
  const called = new Promise<void>((resolve) => (markCalled = resolve));
  const tutor = {
    ...scripted,
    async generateSession(input: Parameters<typeof scripted.generateSession>[0]) {
      markCalled();
      await gate;
      return scripted.generateSession(input);
    },
  };
  return { tutor, called, release };
}

const answer = { courseId: "exemplo", lessonId: "01-primeira", cardId: "check", text: "resposta", elapsedMs: 1000, confidence: "acho" as const };

const fiveCards = Array.from({ length: 5 }, (_, n) => `  - id: c${n + 1}\n    kind: texto\n    prompt: Pergunta ${n + 1}?\n    rubric:\n      criteria:\n        - Responde`).join("\n");

describe("createEnsureToday", () => {
  it("sem perfil grava a sessão de reserva como skipped e não chama o orientador", async () => {
    const { vault, root } = await vaults.make();
    await rm(join(root, "perfil.md"));
    const tutor = createScriptedTutor({ session: goodDraft });
    await createEnsureToday({ vault, tutor, now, log: () => {}, serialize: createSerialQueue() }).ensure();

    const session = await vault.readToday();
    expect(session?.source).toBe("fallback");
    expect(session?.generation.state).toBe("skipped");
    expect(session?.items.map((i) => i.id)).toEqual(["review-exemplo-01-primeira", "lesson-1"]);
    expect(tutor.sessionCalls).toBe(0);
  });

  it("com perfil gera a sessão do agente, uma vez só mesmo com chamadas simultâneas", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({ session: goodDraft });
    const ensureToday = createEnsureToday({ vault, tutor, now, log: () => {}, serialize: createSerialQueue() });
    await Promise.all([ensureToday.ensure(), ensureToday.ensure()]);

    const session = await vault.readToday();
    expect(session).toMatchObject({ source: "agent", rationale: "Revisar e avançar.", notice: null, generation: { state: "done", errorKind: null } });
    expect(session?.generation.attemptedAt).not.toBeNull();
    expect(tutor.sessionCalls).toBe(1);
    await ensureToday.ensure();
    expect(tutor.sessionCalls).toBe(1);
  });

  it("falha do orientador deixa a reserva com aviso e o tipo do erro", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({ session: { error: "limit" } });
    await createEnsureToday({ vault, tutor, now, log: () => {}, serialize: createSerialQueue() }).ensure();

    const session = await vault.readToday();
    expect(session).toMatchObject({ source: "fallback", notice: expect.stringContaining("limite do plano"), generation: { state: "failed", errorKind: "limit" } });
    expect(session?.items).toHaveLength(2);
  });

  it("mantém a sessão de reserva e orienta o login no Claude Code quando falta autenticação", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({ session: { error: "auth" } });
    await createEnsureToday({ vault, tutor, now, log: () => {}, serialize: createSerialQueue() }).ensure();

    const session = await vault.readToday();
    expect(session).toMatchObject({
      source: "fallback",
      notice: expect.stringContaining("claude auth login"),
      generation: { state: "failed", errorKind: "auth" },
    });
    expect(session?.items).toHaveLength(2);
  });

  it("rascunho com aula inexistente vira failed/invalid", async () => {
    const { vault } = await vaults.make();
    const bad: SessionDraft = { rationale: "x", items: [{ kind: "lesson", lessonRef: { courseId: "exemplo", lessonId: "03-terceira" } }] };
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: bad }), now, log: () => {}, serialize: createSerialQueue() }).ensure();
    expect((await vault.readToday())?.generation).toMatchObject({ state: "failed", errorKind: "invalid" });
  });

  it("não troca a sessão quando já há item concluído", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();
    const session = (await vault.readToday())!;
    await vault.writeToday({
      ...session,
      generation: { ...session.generation, state: "skipped" },
      items: session.items.map((i, n) => (n === 0 ? { ...i, status: "done" as const } : i)),
    });
    const good = createScriptedTutor({ session: goodDraft });
    await createEnsureToday({ vault, tutor: good, now, log: () => {}, serialize: createSerialQueue() }).ensure();

    const after = await vault.readToday();
    expect(good.sessionCalls).toBe(1);
    expect(after?.source).toBe("fallback");
    expect(after?.generation.state).toBe("failed");
    expect(after?.items[0]?.status).toBe("done");
  });

  it("running antigo (mais de 5 min) vira failed/timeout sem nova tentativa", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({ session: goodDraft });
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();
    const session = (await vault.readToday())!;
    const attemptedAt = new Date(2026, 10, 30, 11, 50, 0).toISOString();
    await vault.writeToday({ ...session, generation: { state: "running", attemptedAt, finishedAt: null, errorKind: null } });

    await createEnsureToday({ vault, tutor, now, log: () => {}, serialize: createSerialQueue() }).ensure();
    expect((await vault.readToday())?.generation).toMatchObject({ state: "failed", errorKind: "timeout" });
    expect(tutor.sessionCalls).toBe(0);
  });

  it("running recente fica como está", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();
    const session = (await vault.readToday())!;
    const attemptedAt = new Date(2026, 10, 30, 11, 58, 0).toISOString();
    await vault.writeToday({ ...session, generation: { state: "running", attemptedAt, finishedAt: null, errorKind: null } });

    const tutor = createScriptedTutor({ session: goodDraft });
    await createEnsureToday({ vault, tutor, now, log: () => {}, serialize: createSerialQueue() }).ensure();
    expect((await vault.readToday())?.generation.state).toBe("running");
    expect(tutor.sessionCalls).toBe(0);
  });

  it("quando o perfil aparece, uma sessão skipped roda uma geração", async () => {
    const { vault, root } = await vaults.make();
    const profile = (await vault.readProfile())!;
    await rm(join(root, "perfil.md"));
    const tutor = createScriptedTutor({ session: goodDraft });
    const ensureToday = createEnsureToday({ vault, tutor, now, log: () => {}, serialize: createSerialQueue() });
    await ensureToday.ensure();
    expect(tutor.sessionCalls).toBe(0);

    await vault.writeProfile(profile);
    await ensureToday.ensure();
    await ensureToday.ensure();
    expect(tutor.sessionCalls).toBe(1);
    expect((await vault.readToday())?.source).toBe("agent");
  });

  it("arquiva a sessão de outro dia e cria a de hoje", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: goodDraft }), now: () => new Date(2026, 10, 29, 12), log: () => {}, serialize: createSerialQueue() }).ensure();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: goodDraft }), now, log: () => {}, serialize: createSerialQueue() }).ensure();

    expect((await vault.readToday())?.date).toBe("2026-11-30");
    expect((await vault.listSessions("2026-11-29")).map((s) => s.date)).toContain("2026-11-29");
  });

  it("semeia os cartões das aulas concluídas e monta um item de revisão por aula", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();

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
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();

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

    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();

    const { cards } = await vault.readReviewState();
    expect(cards["exemplo/01-primeira#c1"]).toMatchObject({ pendingAssessmentId: null, log: [{ at: gradedAt, rating: 4, assessmentId: "av-c1" }] });
    expect(cards["exemplo/01-primeira#c2"]).toMatchObject({ pendingAssessmentId: null, log: [] });
    expect(cards["exemplo/01-primeira#c3"]).toMatchObject({ pendingAssessmentId: "av-c3", log: [] });
    expect(cards["exemplo/01-primeira#c4"]).toMatchObject({ pendingAssessmentId: null, log: [logged] });
    const [review] = (await vault.readToday())!.items;
    expect(review?.kind === "review" && review.cards.map((c) => c.id).sort()).toEqual(["c1", "c2", "c4"]);
  });

  it("cartões órfãos (aula apagada ou cartão removido) não ocupam as vagas do dia e continuam no arquivo", async () => {
    const { vault } = await vaults.make();
    const old = newReviewCard("texto", new Date(2026, 9, 1));
    const orphans = Object.fromEntries([
      ...Array.from({ length: 9 }, (_, n) => [`apagado/01-primeira#c${n}`, old] as const),
      ["exemplo/01-primeira#removido", old] as const,
    ]);
    await vault.writeReviewState({ version: 1, cards: { ...orphans, "exemplo/01-primeira#check": newReviewCard("texto", new Date(2026, 10, 1)) } });

    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();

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

    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();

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

    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();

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
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();

    expect((await vault.readReviewState()).cards).toEqual({});
    expect((await vault.readToday())!.items.map((i) => i.kind)).toEqual(["lesson"]);
  });

  it("a revisão fica na frente e fora do limite de minutos quando o agente gera a sessão", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: goodDraft }), now, log: () => {}, serialize: createSerialQueue() }).ensure();
    const session = (await vault.readToday())!;
    expect(session.source).toBe("agent");
    expect(session.items.map((i) => i.kind)).toEqual(["review", "lesson"]);
  });

  it("cartão respondido enquanto o orientador falha continua respondido", async () => {
    const { vault } = await vaults.make();
    const serialize = createSerialQueue();
    const cardDeps = { vault, now, gradePending: async () => {}, log: () => {} };
    const g = gatedTutor({ error: "limit" });
    const ensuring = createEnsureToday({ vault, tutor: g.tutor, now, log: () => {}, serialize }).ensure();
    await g.called;
    const first = await serialize(() => answerCard(cardDeps, answer));
    g.release();
    await ensuring;

    const session = (await vault.readToday())!;
    expect(session.generation.state).toBe("failed");
    const review = session.items.find((i) => i.id === "review-exemplo-01-primeira");
    expect(review).toMatchObject({ status: "done", cards: [{ id: "check", status: "answered" }] });
    expect(await vault.listAssessments()).toHaveLength(1);
    const again = await serialize(() => answerCard(cardDeps, answer));
    expect(again).toEqual(first);
    expect(await vault.listAssessments()).toHaveLength(1);
  });

  it("cartão respondido durante a geração impede trocar a sessão e continua respondido", async () => {
    const { vault } = await vaults.make();
    const serialize = createSerialQueue();
    const cardDeps = { vault, now, gradePending: async () => {}, log: () => {} };
    const g = gatedTutor(goodDraft);
    const ensuring = createEnsureToday({ vault, tutor: g.tutor, now, log: () => {}, serialize }).ensure();
    await g.called;
    await serialize(() => answerCard(cardDeps, answer));
    g.release();
    await ensuring;

    const session = (await vault.readToday())!;
    expect(session).toMatchObject({ source: "fallback", generation: { state: "failed", errorKind: null } });
    expect(session.items.find((i) => i.id === "review-exemplo-01-primeira")).toMatchObject({ cards: [{ id: "check", status: "answered" }] });
  });

  it("o resultado do orientador espera a fila", async () => {
    const { vault } = await vaults.make();
    const serialize = createSerialQueue();
    const g = gatedTutor(goodDraft);
    const ensuring = createEnsureToday({ vault, tutor: g.tutor, now, log: () => {}, serialize }).ensure();
    await g.called;
    let unblock!: () => void;
    const held = serialize(() => new Promise<void>((resolve) => (unblock = resolve)));
    g.release();
    await sleep(30);
    expect((await vault.readToday())?.generation.state).toBe("running");
    unblock();
    await held;
    await ensuring;
    expect((await vault.readToday())?.generation.state).toBe("done");
  });
});
