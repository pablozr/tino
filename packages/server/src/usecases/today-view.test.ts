import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Assessment, Routine } from "@tino/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { directionFileSample } from "../../../core/src/direction/direction.test-data.ts";
import { createFakeIndex } from "../testing/fake-index.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createEnsureToday } from "./ensure-today.ts";
import { buildTodayView } from "./today-view.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);

describe("buildTodayView", () => {
  it("monta o andamento com o histórico do índice", async () => {
    const { vault } = await vaults.make();
    const listCourses = vi.spyOn(vault, "listCourses");
    const index = createFakeIndex([
      { date: "2026-11-29", source: "agent", itemsTotal: 2, itemsDone: 2, minutesPlanned: 13, minutesDone: 13 },
      { date: "2026-11-28", source: "agent", itemsTotal: 2, itemsDone: 0, minutesPlanned: 13, minutesDone: 0 },
    ]);
    const view = await buildTodayView({ vault, index, now });

    expect(view.session).toBeNull();
    expect(view.needsInterview).toBe(false);
    expect(view.andamento.course).toEqual({ id: "exemplo", title: "Curso de exemplo", done: 1, total: 3 });
    expect(view.andamento.last14).toHaveLength(14);
    expect(view.andamento.last14[12]).toBe(true);
    expect(view.andamento.last14[11]).toBe(false);
    expect(view.andamento.sessions14).toBe(1);
    expect(listCourses).toHaveBeenCalledExactlyOnceWith("exemplo");
  });

  it("conta o dia em que só houve respostas, uma vez", async () => {
    const { vault } = await vaults.make();
    const item = { target: "exercise", courseId: "exemplo", lessonId: "outra" };
    const answered = (day: number) => ({ answeredAt: new Date(2026, 10, day, 12).toISOString(), item }) as Assessment;
    vi.spyOn(vault, "listAssessments").mockResolvedValue([answered(29), answered(29), answered(27)]);
    const index = createFakeIndex([{ date: "2026-11-29", source: "agent", itemsTotal: 2, itemsDone: 2, minutesPlanned: 13, minutesDone: 13 }]);
    const view = await buildTodayView({ vault, index, now });
    expect(view.andamento.sessions14).toBe(2);
    expect(view.andamento.last14.slice(10)).toEqual([true, false, true, false]);
  });

  it("conta o dia em que só houve aula concluída, sem resposta nem sessão", async () => {
    const { vault } = await vaults.make();
    const completedAt = new Date(2026, 10, 27, 12).toISOString();
    vi.spyOn(vault, "readProgress").mockResolvedValue({ version: 1, lessons: { "exemplo/outra": { completedAt } } });
    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(view.andamento.sessions14).toBe(1);
    expect(view.andamento.last14.slice(10)).toEqual([true, false, false, false]);
  });

  it("conta o dia em que só houve resposta a um passo da aula", async () => {
    const { vault } = await vaults.make();
    const at = { check: new Date(2026, 10, 28, 12).toISOString() };
    await vault.writeStepAnswers({ version: 1, lessons: { "exemplo/02-segunda": { um: { asked: "q", check: 1, at } } } });
    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(view.andamento.sessions14).toBe(1);
    expect(view.andamento.last14.slice(10)).toEqual([false, true, false, false]);
  });

  it("conta o dia de hoje pelo arquivo, mesmo com o índice atrasado", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
    const session = (await vault.readToday())!;
    await vault.writeToday({ ...session, items: session.items.map((i, n) => (n === 0 ? { ...i, status: "done" as const } : i)) });

    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(view.andamento.last14[13]).toBe(true);
    expect(view.session?.items).toHaveLength(2);
  });

  it("não devolve a sessão de outro dia que ainda não foi arquivada", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();

    const tomorrow = () => new Date(2026, 11, 1, 8, 0, 0);
    const view = await buildTodayView({ vault, index: createFakeIndex(), now: tomorrow });
    expect(view.session).toBeNull();
  });

  it("com a sessão de hoje montada, a próxima revisão dos cartões novos fica para amanhã", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
    const cards = Object.keys((await vault.readReviewState()).cards).length;

    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(cards).toBeGreaterThan(0);
    expect(view.nextReview).toEqual({ date: "2026-12-01", cards });
  });

  it("o aviso da próxima revisão não conta cartão retirado da aula nem de aula apagada", async () => {
    const { vault, root } = await vaults.make();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
    const state = await vault.readReviewState();
    const [key, card] = Object.entries(state.cards)[0]!;
    const cards = Object.keys(state.cards).length;
    await vault.writeReviewState({ ...state, cards: { ...state.cards, "exemplo/01-primeira#retirado": card, "exemplo/09-apagada#c1": card } });

    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(view.nextReview).toEqual({ date: "2026-12-01", cards });

    await rm(join(root, "cursos", `${key.split("#")[0]}.md`));
    expect((await buildTodayView({ vault, index: createFakeIndex(), now })).nextReview).toBeNull();
  });

  it("sem sessão gravada, o próximo passo não propõe rever cartão de aula apagada", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
    const state = await vault.readReviewState();
    const card = Object.values(state.cards)[0]!;
    const due = { ...card, fsrs: { ...card.fsrs, due: now().toISOString() } };
    await vault.writeReviewState({ ...state, cards: { "exemplo/09-apagada#c1": due } });
    await vault.archiveToday();

    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect([view.nextStep?.now.kind, view.nextStep?.then?.kind]).not.toContain("review");
  });

  it("arquivar o estudo depois de montado o dia tira dele a revisão e a aula, e desarquivar devolve", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
    const before = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(before.nextStep?.now.kind).toBe("review");

    await vault.writeStudies({ version: 1, archived: ["exemplo"] });
    const archived = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(archived.session?.items).toEqual([]);
    expect(archived.nextStep).toMatchObject({ now: { kind: "choose_direction" }, then: null });
    expect(archived.nextReview).toBeNull();

    await vault.writeStudies({ version: 1, archived: [] });
    expect(await buildTodayView({ vault, index: createFakeIndex(), now })).toEqual(before);
  });

  it("sem sessão gravada, o próximo passo não propõe rever cartão de estudo arquivado", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
    await vault.archiveToday();
    await vault.writeStudies({ version: 1, archived: ["exemplo"] });
    expect((await buildTodayView({ vault, index: createFakeIndex(), now })).nextStep).toMatchObject({ now: { kind: "choose_direction" }, then: null });
  });

  it("não mostra próximo passo da trilha quando o curso não tem conceitos", async () => {
    const { vault } = await vaults.make();
    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(view.andamento.trail).toBeNull();
  });

  it("mostra o primeiro nó liberado da trilha do curso atual (as aulas escritas repetem o conceito, então o nó é a própria aula)", async () => {
    const { vault } = await vaults.make();
    const course = await vault.readCourse("exemplo");
    if (!course.ok) throw new Error("fixture sem curso");
    await vault.writeCourse({
      ...course.value,
      outline: course.value.outline.map((item, n) => ({ ...item, concepts: [{ id: `conceito-${n + 1}`, label: `Conceito ${n + 1}`, ...(n > 0 ? { requires: [`conceito-${n}`] } : {}) }] })),
    });
    const view = await buildTodayView({ vault, index: createFakeIndex(), now });
    expect(view.andamento.trail).toEqual({ courseId: "exemplo", courseTitle: "Curso de exemplo", label: "Segunda" });
  });

  describe("próximo passo", () => {
    it("sem sessão montada, aponta a aula escrita do foco e depois a só planejada", async () => {
      const { vault } = await vaults.make();
      const { nextStep } = await buildTodayView({ vault, index: createFakeIndex(), now });
      expect(nextStep?.now).toMatchObject({ kind: "start_lesson", lessonRef: { courseId: "exemplo", lessonId: "02-segunda" }, courseTitle: "Curso de exemplo", reason: { code: "next_lesson", done: 1, total: 3 } });
      expect(nextStep?.then).toMatchObject({ kind: "prepare_lesson", lessonRef: { courseId: "exemplo", lessonId: "03-terceira" } });
    });

    it("com a sessão montada, os cartões vencidos vêm antes da aula", async () => {
      const { vault } = await vaults.make();
      await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
      const { nextStep } = await buildTodayView({ vault, index: createFakeIndex(), now });
      expect(nextStep?.now).toMatchObject({ kind: "review", lessons: [{ lessonRef: { courseId: "exemplo", lessonId: "01-primeira" } }], reason: { code: "cards_due" } });
      expect(nextStep?.then?.kind).toBe("start_lesson");
    });

    it("aula apagada depois de montada a sessão não prende o próximo passo na revisão dela", async () => {
      const { vault, root } = await vaults.make();
      await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
      await rm(join(root, "cursos", "exemplo", "01-primeira.md"));
      const view = await buildTodayView({ vault, index: createFakeIndex(), now }, 10);
      expect(view.nextStep?.now.kind).toBe("start_lesson");
      expect(view.shortStep?.kind).toBe("start_lesson");
      expect(view.session?.items.filter((item) => item.kind === "review")).toEqual([]);
      expect((await vault.readToday())?.items.some((item) => item.kind === "review")).toBe(true);
    });

    it("a sessão enviada à tela perde só o cartão que saiu da aula, e a revisão já respondida fecha", async () => {
      const { vault } = await vaults.make();
      await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
      const stored = (await vault.readToday())!;
      const gone = { id: "saiu", kind: "texto" as const, prompt: "Pergunta antiga?", status: "pending" as const };
      const withGone = (status: "pending" | "answered") => ({
        ...stored,
        items: stored.items.map((item) => (item.kind === "review" ? { ...item, cards: [...item.cards.map((card) => ({ ...card, status })), gone] } : item)),
      });
      const review = async () => (await buildTodayView({ vault, index: createFakeIndex(), now })).session?.items.find((item) => item.kind === "review");
      await vault.writeToday(withGone("pending"));
      expect(await review()).toEqual(stored.items.find((item) => item.kind === "review"));
      await vault.writeToday(withGone("answered"));
      expect((await review())?.status).toBe("done");
    });

    it("sem plano ou com o foco arquivado, pede para escolher o rumo", async () => {
      const { vault, root } = await vaults.make();
      expect((await buildTodayView({ vault, index: createFakeIndex(), now })).andamento.course?.id).toBe("exemplo");
      await vault.writeStudies({ version: 1, archived: ["exemplo"] });
      const choose = { now: { kind: "choose_direction", minutes: null, reason: { code: "no_focus" } }, then: null };
      const archived = await buildTodayView({ vault, index: createFakeIndex(), now });
      expect(archived.nextStep).toEqual(choose);
      expect(archived.andamento).toMatchObject({ course: null, trail: null });
      await vault.writeStudies({ version: 1, archived: [] });
      await rm(join(root, "plano.md"));
      expect((await buildTodayView({ vault, index: createFakeIndex(), now })).nextStep).toEqual(choose);
    });
  });

  it("com o foco terminado, continua outro estudo já começado, sem trocar o foco nem abrir arquivado", async () => {
    const { vault } = await vaults.make();
    const course = await vault.readCourse("exemplo");
    const lesson = await vault.readLesson({ courseId: "exemplo", lessonId: "01-primeira" });
    if (!course.ok || !lesson.ok) throw new Error("fixture inválida");
    const { outline } = course.value;
    await vault.writeCourse({ ...course.value, id: "outro", title: "Outro curso" });
    for (const { id } of outline) await vault.writeLesson("outro", { ...lesson.value, id });
    const completedAt = new Date(2026, 10, 20, 12).toISOString();
    for (const { id } of outline) await vault.writeLesson("exemplo", { ...lesson.value, id });
    const finished = Object.fromEntries(outline.map(({ id }) => [`exemplo/${id}`, { completedAt }]));
    const step = () => buildTodayView({ vault, index: createFakeIndex(), now });

    await vault.writeProgress({ version: 1, lessons: finished });
    expect((await step()).nextStep).toMatchObject({ now: { kind: "choose_direction", reason: { code: "course_finished" } }, then: null });
    // Sem prova, a trilha ainda teria um nó por firmar; com as aulas concluídas ele não é "o próximo".
    await vault.writeCourse({ ...course.value, outline: outline.map((item, n) => ({ ...item, concepts: [{ id: `conceito-${n + 1}`, label: `Conceito ${n + 1}` }] })) });
    expect((await step()).andamento.trail).toBeNull();

    await vault.writeProgress({ version: 1, lessons: { ...finished, "outro/01-primeira": { completedAt } } });
    const view = await step();
    expect(view.nextStep).toMatchObject({ now: { kind: "start_lesson", lessonRef: { courseId: "outro", lessonId: outline[1]!.id } }, then: { kind: "choose_direction" } });
    expect(view.andamento.course?.id).toBe("exemplo");

    await vault.writeStudies({ version: 1, archived: ["outro"] });
    expect((await step()).nextStep?.now.kind).toBe("choose_direction");
  });

  describe("dia da rotina", () => {
    // 30/11/2026 é segunda-feira.
    const routine = (weekday: number): Routine => ({ version: 1, days: [{ weekday, cue: "Depois do jantar", time: "19:30", minutes: 40 }], slack: 0, closedWeek: null });

    it("sem rotina, informa os minutos do plano", async () => {
      const { vault } = await vaults.make();
      const { dailyMinutes } = (await vault.readPlan())!;
      const view = await buildTodayView({ vault, index: createFakeIndex(), now });
      expect(view.studyDay).toEqual({ source: "plan", free: false, minutes: dailyMinutes, cue: null, time: null, next: null });
    });

    it("em dia livre, diz qual é o próximo dia e mantém o próximo passo", async () => {
      const { vault } = await vaults.make();
      await vault.writeRoutine(routine(3), null);
      const view = await buildTodayView({ vault, index: createFakeIndex(), now });
      expect(view.studyDay).toEqual({
        source: "routine", free: true, minutes: null, cue: null, time: null,
        next: { date: "2026-12-02", weekday: 3, cue: "Depois do jantar", time: "19:30", minutes: 40 },
      });
      expect(view.nextStep?.now.kind).toBe("start_lesson");
    });

    it("com rotina, os dias livres não viram dias sem sessão", async () => {
      const { vault } = await vaults.make();
      const index = createFakeIndex([{ date: "2026-11-25", source: "agent", itemsTotal: 1, itemsDone: 1, minutesPlanned: 10, minutesDone: 10 }]);
      expect((await buildTodayView({ vault, index, now })).andamento.streakNote).not.toBeNull();
      await vault.writeRoutine(routine(3), null);
      expect((await buildTodayView({ vault, index, now })).andamento.streakNote).toBeNull();
    });
  });

  describe("fechamento da semana", () => {
    // Segunda, 30/11/2026: a semana passada vai de 23 a 29.
    const day = (weekday: number) => ({ weekday, cue: null, time: null, minutes: 25, since: "2026-11-01" });
    const routine: Routine = { version: 1, days: [day(2), day(4)], slack: 1, closedWeek: null };
    const session = (date: string, itemsDone: number) => ({ date, source: "fallback" as const, itemsTotal: 2, itemsDone, minutesPlanned: 10, minutesDone: 5 });

    it("sem rotina, não há resumo", async () => {
      const { vault } = await vaults.make();
      expect((await buildTodayView({ vault, index: createFakeIndex(), now })).weekClosing).toBeNull();
    });

    it("conta sessão, aula concluída fora da sessão e resposta, e para de aparecer quando fechada", async () => {
      const { vault } = await vaults.make();
      const written = await vault.writeRoutine(routine, null);
      const revision = written.ok ? written.revision : "";
      const local = (d: number) => new Date(2026, 10, d, 23, 30).toISOString();
      await vault.writeProgress({ version: 1, lessons: { "exemplo/01-primeira": { completedAt: local(24) } } });
      vi.spyOn(vault, "listAssessments").mockResolvedValue([{ answeredAt: local(27), item: { target: "exercise", courseId: "exemplo", lessonId: "outra" } } as Assessment]);
      const index = createFakeIndex([session("2026-11-25", 1), session("2026-11-26", 0)]);

      const view = await buildTodayView({ vault, index, now });
      expect(view.weekClosing).toEqual({ week: "2026-11-23", revision, weekdays: [2, 4], studied: 3, agreed: { total: 2, studied: 1 }, lessons: 1, fulfilled: true, drop: 4 });

      await vault.writeRoutine({ ...routine, closedWeek: "2026-11-23" }, revision);
      expect((await buildTodayView({ vault, index, now })).weekClosing).toBeNull();
    });

    it("cita o cartão que ainda falha na semana fechada, com o enunciado", async () => {
      const { vault } = await vaults.make();
      await vault.writeRoutine(routine, null);
      const miss = (id: string, d: number) => ({
        id, status: "corrigida", score: 0, answer: { confidence: "acho" }, answeredAt: new Date(2026, 10, d, 12).toISOString(),
        item: { target: "card", courseId: "exemplo", lessonId: "01-primeira", cardId: "check" },
      }) as unknown as Assessment;
      // Só o cartão que está na agenda de revisão (e ainda existe na aula) pode ser citado.
      await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
      const state = await vault.readReviewState();
      const card = Object.values(state.cards)[0]!;
      await vault.writeReviewState({ ...state, cards: { "exemplo/01-primeira#check": card } });
      vi.spyOn(vault, "listAssessments").mockResolvedValue([miss("antes", 20), miss("na-semana", 24)]);
      const { weekClosing } = await buildTodayView({ vault, index: createFakeIndex(), now });
      expect(weekClosing).not.toHaveProperty("firmed");
      expect(weekClosing?.failing).toMatchObject({ lessonRef: { courseId: "exemplo", lessonId: "01-primeira" }, cardId: "check", prompt: expect.any(String) });
    });

    it("conta a última sessão mesmo antes de ela ser arquivada", async () => {
      const { vault } = await vaults.make();
      const thursday = () => new Date(2026, 10, 26, 12);
      await createEnsureToday({ vault, now: thursday, serialize: createSerialQueue() }).ensure();
      const stored = (await vault.readToday())!;
      await vault.writeToday({ ...stored, items: stored.items.map((item) => ({ ...item, status: "done" as const })) });
      await vault.writeRoutine(routine, null);
      expect((await buildTodayView({ vault, index: createFakeIndex(), now })).weekClosing).toMatchObject({ agreed: { total: 2, studied: 1 } });
    });
  });

  describe("teste da direção e conversa aberta", () => {
    async function withTrial(chosenOn: Date) {
      const made = await vaults.make();
      const { name } = await made.vault.addDirection(directionFileSample());
      await made.vault.chooseDirection(name, { directionId: "dados", at: chosenOn.toISOString(), courseId: "exemplo" });
      return { ...made, name, view: () => buildTodayView({ vault: made.vault, index: createFakeIndex(), now }) };
    }

    it("dentro do prazo não pergunta; depois dele, fechar o teste é o passo, com o que foi feito", async () => {
      // 10 dias: de 21/11 a 30/11 inclusive, e hoje é 30/11.
      expect((await (await withTrial(new Date(2026, 10, 21, 12))).view()).nextStep?.now.kind).toBe("start_lesson");
      const { vault, view } = await withTrial(new Date(2026, 10, 20, 12));
      await vault.writeProgress({ version: 1, lessons: { "exemplo/01-primeira": { completedAt: new Date(2026, 10, 24, 12).toISOString() } } });
      const { nextStep } = await view();
      expect(nextStep?.now).toMatchObject({ kind: "close_trial", trial: { title: "Direção dados", endedOn: "2026-11-29", studied: 1, lessons: 1, total: 3 } });
      expect(nextStep?.then?.kind).toBe("start_lesson");
    });

    it("o fechamento da semana espera o do teste", async () => {
      const { vault, name, view } = await withTrial(new Date(2026, 10, 10, 12));
      await vault.writeRoutine({ version: 1, days: [{ weekday: 2, cue: null, time: null, minutes: 20 }], slack: 0, closedWeek: null }, null);
      await vault.writeProgress({ version: 1, lessons: { "exemplo/01-primeira": { completedAt: new Date(2026, 10, 24, 12).toISOString() } } });
      expect((await view()).weekClosing).toBeNull();
      const { chosen } = (await vault.listDirections())[0]!;
      await vault.chooseDirection(name, { ...chosen!, closed: { at: now().toISOString(), outcome: "continue" } });
      const closed = await view();
      expect(closed.nextStep?.now.kind).toBe("start_lesson");
      expect(closed.weekClosing).not.toBeNull();
    });

    it("traz o pedido que ficou aberto na última conversa geral", async () => {
      const { vault } = await vaults.make();
      const view = async () => (await buildTodayView({ vault, index: createFakeIndex(), now })).openRequest;
      expect(await view()).toBeNull();
      await vault.appendConversation("2026-11-28", { at: "2026-11-28T12:00:00.000Z", role: "user", text: "Quero aprender inflação" });
      await vault.appendConversation("2026-11-28", { at: "2026-11-28T12:01:00.000Z", role: "assistant", text: "Para quê?" });
      expect(await view()).toEqual({ date: "2026-11-28", text: "Quero aprender inflação" });
      // Com a resposta ainda sendo escrita, o pedido não ficou para trás.
      expect((await buildTodayView({ vault, index: createFakeIndex(), now, answering: () => true })).openRequest).toBeNull();
      await vault.appendConversation("2026-11-30", { at: now().toISOString(), role: "user", text: "O que é fila?" });
      await vault.appendConversation("2026-11-30", { at: now().toISOString(), role: "assistant", text: "Uma lista de espera." });
      expect(await view()).toBeNull();
    });

    it("perfil que existe e não abre não pede entrevista", async () => {
      const { vault, root } = await vaults.make();
      await writeFile(join(root, "perfil.md"), "---\nupdatedAt: [\n---\nmeu perfil", "utf8");
      expect((await buildTodayView({ vault, index: createFakeIndex(), now })).needsInterview).toBe(false);
      await rm(join(root, "perfil.md"));
      expect((await buildTodayView({ vault, index: createFakeIndex(), now })).needsInterview).toBe(true);
    });
  });

  it("com minutos pedidos, traz o passo curto sem gravar nada", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
    const writes = [vi.spyOn(vault, "writeToday"), vi.spyOn(vault, "writeReviewState")];
    const deps = { vault, index: createFakeIndex(), now };
    expect(await buildTodayView(deps)).not.toHaveProperty("shortStep");
    expect((await buildTodayView(deps, 10)).shortStep).toEqual({
      kind: "review", minutes: 2, cards: [{ lessonRef: { courseId: "exemplo", lessonId: "01-primeira" }, cardId: "check" }], remaining: 0,
    });
    for (const write of writes) expect(write).not.toHaveBeenCalled();
  });
});
