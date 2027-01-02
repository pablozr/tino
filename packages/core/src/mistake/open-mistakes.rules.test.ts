import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import { sampleCards, sampleLesson } from "../lesson/lesson.test-data.ts";
import { openMistakes, resumedMistake } from "./open-mistakes.rules.ts";

const unica = { id: "entrega-unica", label: "acha que a fila entrega uma vez só" };
const now = new Date("2026-11-30T12:00:00-03:00");

/** Aula com exercício de opção (erro na 1) e três cartões; `declares` põe o erro na régua do exercício. */
function lesson(id: string, declares = true) {
  const { exercise } = sampleLesson();
  return sampleLesson({ id, exercise: { ...exercise, rubric: { ...exercise.rubric, ...(declares && { misconceptions: [{ option: 1, ...unica }] }) } }, cards: sampleCards() });
}

function answer(lessonId: string, day: string, over: Partial<Assessment> & { cardId?: string; courseId?: string } = {}): Assessment {
  const { cardId, courseId = "backend", ...rest } = over;
  const answeredAt = `2026-${day}T10:00:00-03:00`;
  return {
    id: `${lessonId}#${cardId ?? "exercise"}@${answeredAt}`,
    item: cardId === undefined ? { target: "exercise", courseId, lessonId } : { target: "card", courseId, lessonId, cardId },
    answer: { option: 2, text: "" },
    answeredAt,
    elapsedMs: null,
    status: "corrigida",
    score: 100,
    option: null,
    criteria: [],
    gradedBy: { by: "core" },
    gradedAt: answeredAt,
    ...rest,
  };
}
const wrong = (lessonId: string, day: string, mistake = unica, over: Parameters<typeof answer>[2] = {}) =>
  answer(lessonId, day, { answer: { option: 1, text: " a fila garante " }, score: 0, mistake: { ...mistake, source: "opcao" }, ...over });

const lessons = [lesson("01-filas"), lesson("02-cache"), lesson("03-retries", false)];
const ids = (assessments: Assessment[]) => openMistakes({ courseId: "backend", lessons, assessments, now }).map((m) => m.id);

describe("erros abertos do curso", () => {
  it("diz qual foi o erro, onde ocorreu e o que o aluno respondeu", () => {
    expect(openMistakes({ courseId: "backend", lessons, assessments: [wrong("01-filas", "11-20")], now })).toEqual([
      {
        ...unica,
        count: 1,
        lastAt: "2026-11-20T10:00:00-03:00",
        lessonId: "01-filas",
        source: "exercise",
        question: "Um serviço de pagamentos recebe a mesma mensagem duas vezes. O que você coloca no consumidor?",
        option: "Nada, a fila garante entrega única",
        text: "a fila garante",
      },
    ]);
  });

  it("no caso novo do cartão, traz a pergunta e a opção que o aluno viu, e a régua dele fecha o erro", () => {
    const [selecao, ...resto] = sampleCards();
    const variant = { prompt: "E num e-mail?", options: ["Sai uma vez", "Pode sair duas"], rubric: { expectedOption: 2, criteria: ["c"], misconceptions: [{ option: 1, ...unica }] } };
    const withVariant = [lesson("01-filas"), { ...lesson("02-cache", false), cards: [{ ...selecao!, variant }, ...resto] }];
    const open = (assessments: Assessment[]) => openMistakes({ courseId: "backend", lessons: withVariant, assessments, now });
    const novo = { cardId: selecao!.id, variant: true as const };
    expect(open([wrong("02-cache", "11-20", unica, novo)])).toMatchObject([{ question: "E num e-mail?", option: "Sai uma vez" }]);
    expect(open([wrong("01-filas", "11-20"), answer("02-cache", "11-22", novo)])).toEqual([]);
    expect(open([wrong("01-filas", "11-20"), answer("02-cache", "11-22", { cardId: selecao!.id })])).toHaveLength(1);
  });

  it("fecha com acerto posterior em outra pergunta que nomeia o mesmo erro", () => {
    expect(ids([answer("02-cache", "11-22"), wrong("01-filas", "11-20")])).toEqual([]);
  });

  it("fecha com acerto posterior na mesma pergunta, mesmo sem o erro na régua", () => {
    const card = { cardId: "chave" };
    expect(ids([wrong("03-retries", "11-20", unica, card), answer("03-retries", "11-22", card)])).toEqual([]);
  });

  it.each([
    ["acerto anterior ao erro", answer("02-cache", "11-18")],
    ["chute certo", answer("02-cache", "11-22", { answer: { option: 2, text: "", confidence: "chute" } })],
    ["nota parcial", answer("02-cache", "11-22", { score: 60 })],
    ["resposta sem correção", answer("02-cache", "11-22", { status: "pendente", score: null })],
    ["acerto em pergunta que não trata do erro", answer("03-retries", "11-22")],
    ["acerto em outro curso", answer("02-cache", "11-22", { courseId: "outro" })],
  ])("continua aberto com %s", (_, later) => {
    expect(ids([wrong("01-filas", "11-20"), later])).toEqual(["entrega-unica"]);
  });

  it("reabre quando o erro volta depois do acerto, e a conta recomeça", () => {
    const assessments = [wrong("01-filas", "11-20"), answer("02-cache", "11-22"), wrong("01-filas", "11-24", unica, { cardId: "chave" })];
    expect(openMistakes({ courseId: "backend", lessons, assessments, now })).toMatchObject([{ count: 1, source: "card", lastAt: "2026-11-24T10:00:00-03:00" }]);
  });

  it("põe o mais repetido na frente e, no empate, o mais recente", () => {
    const other = (id: string) => ({ id, label: id });
    const card = (cardId: string) => ({ cardId });
    expect(ids([
      wrong("01-filas", "11-10"),
      wrong("02-cache", "11-11"),
      wrong("03-retries", "11-20", other("antigo"), card("chave")),
      wrong("03-retries", "11-25", other("recente"), card("estado")),
    ])).toEqual(["entrega-unica", "recente", "antigo"]);
  });

  it("ignora outro curso, erro com mais de 60 dias e pergunta que saiu da aula", () => {
    expect(ids([wrong("01-filas", "11-20", unica, { courseId: "outro" }), wrong("01-filas", "09-20"), wrong("01-filas", "11-20", unica, { cardId: "sumiu" })])).toEqual([]);
  });
});

describe("erro que a aula retoma", () => {
  const resumed = (lessonId: string, assessments: Assessment[]) => resumedMistake({ courseId: "backend", lessonId, lessons, assessments, now });

  it("é o erro aberto de uma aula anterior que a régua desta nomeia", () => {
    expect(resumed("02-cache", [wrong("01-filas", "11-20")])).toMatchObject({ ...unica, lessonId: "01-filas" });
  });

  it("não muda depois que o aluno acerta ou erra nesta aula", () => {
    expect(resumed("02-cache", [wrong("01-filas", "11-20"), answer("02-cache", "11-22")])).toMatchObject({ lessonId: "01-filas" });
    expect(resumed("02-cache", [wrong("01-filas", "11-20"), wrong("02-cache", "11-22")])).toMatchObject({ lessonId: "01-filas", count: 1 });
  });

  it("não existe sem o erro na régua, sem erro anterior ou quando ele veio de aula posterior", () => {
    expect(resumed("03-retries", [wrong("01-filas", "11-20")])).toBeNull();
    expect(resumed("02-cache", [])).toBeNull();
    expect(resumed("01-filas", [wrong("02-cache", "11-20")])).toBeNull();
  });
});
