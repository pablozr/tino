import { describe, expect, it } from "vitest";
import { assessmentId, checkOption, combineScore, exerciseAssessment, exerciseGradeItem, isBlankAnswer, lastCardAssessment, normalizeSpaces, scoreFromCriteria, validateGradedItem } from "./assessment.rules.ts";
import { assessmentSchema, criterionResultSchema, reasoningSchema } from "./assessment.schema.ts";
import type { CriterionResult, CriterionVerdict, GradeItem } from "./assessment.types.ts";

function result(verdict: CriterionVerdict, criterion = "Cita reentrega", evidence = "a fila reentrega"): CriterionResult {
  return { criterion, verdict, evidence: verdict === "nao_atendido" ? "" : evidence, justification: "ok" };
}

const item: GradeItem = {
  id: "i1",
  prompt: "Por quê?",
  criteria: ["Cita reentrega", "Liga a chave ao efeito"],
  answer: "Porque a  fila reentrega\nmensagens e a chave evita efeito duplo",
};

describe("nota por critérios", () => {
  it("atendido vale 1, parcial 0,5 e não atendido 0", () => {
    expect(scoreFromCriteria([result("atendido"), result("atendido")])).toBe(100);
    expect(scoreFromCriteria([result("atendido"), result("parcial")])).toBe(75);
    expect(scoreFromCriteria([result("nao_atendido"), result("nao_atendido")])).toBe(0);
  });

  it("arredonda a média", () => {
    expect(scoreFromCriteria([result("atendido"), result("nao_atendido"), result("nao_atendido")])).toBe(33);
    expect(scoreFromCriteria([result("atendido"), result("atendido"), result("nao_atendido")])).toBe(67);
  });

  it("combina opção e texto meio a meio", () => {
    expect(combineScore(true, 60)).toBe(80);
    expect(combineScore(false, 60)).toBe(30);
    expect(combineScore(true, null)).toBe(100);
    expect(combineScore(false, null)).toBe(0);
    expect(combineScore(null, 45)).toBe(45);
  });
});

describe("última avaliação do cartão", () => {
  const ref = { courseId: "c", lessonId: "01-a" };
  const card = (cardId: string, id: string) => assessmentSchema.parse({
    id,
    item: { target: "card", ...ref, cardId },
    answer: { text: "" },
    answeredAt: "2026-11-30T10:00:00.000Z",
    elapsedMs: 1000,
    status: "corrigida",
    score: 0,
    option: null,
    criteria: [],
    gradedBy: { by: "core" },
    gradedAt: "2026-11-30T10:00:00.000Z",
  });

  it("pega a mais recente do cartão e ignora outros cartões", () => {
    const list = [card("a", "1"), card("b", "2"), card("a", "3")];
    expect(lastCardAssessment(list, ref, "a")?.id).toBe("3");
    expect(lastCardAssessment(list, { ...ref, lessonId: "02-b" }, "a")).toBeUndefined();
    expect(lastCardAssessment(list, ref, "z")).toBeUndefined();
  });
});

describe("resposta e opção", () => {
  it("reconhece resposta em branco", () => {
    expect(isBlankAnswer({ text: "  \n" })).toBe(true);
    expect(isBlankAnswer({ option: 0, text: "" })).toBe(false);
    expect(isBlankAnswer({ text: "x" })).toBe(false);
  });

  it("confere a opção", () => {
    expect(checkOption(2, 2)).toEqual({ chosen: 2, expected: 2, correct: true });
    expect(checkOption(1, 2).correct).toBe(false);
  });

  it("monta o id da avaliação", () => {
    const at = "2026-11-30T10:00:00-03:00";
    expect(assessmentId({ target: "exercise", courseId: "sd", lessonId: "03-filas" }, at)).toBe(`sd/03-filas#exercise@${at}`);
    expect(assessmentId({ target: "card", courseId: "sd", lessonId: "03-filas", cardId: "idem" }, at)).toBe(`sd/03-filas#idem@${at}`);
  });

  it("normaliza espaços", () => {
    expect(normalizeSpaces("  a \n b\t c ")).toBe("a b c");
  });
});

describe("validação do veredito do corretor", () => {
  const criteria = ["Cita reentrega", "Liga a chave ao efeito"];

  it("aceita evidência com espaços diferentes da resposta", () => {
    const out = { id: "i1", criteria: [result("atendido", criteria[0], "fila   reentrega mensagens"), result("atendido", criteria[1], "a chave evita")] };
    expect(validateGradedItem(item, out)).toEqual({ ok: true, value: { criteria: out.criteria, mistake: null, reasoning: null } });
  });

  it("recusa paráfrase como evidência", () => {
    const out = { id: "i1", criteria: [result("atendido", criteria[0], "mensagens chegam repetidas"), result("atendido", criteria[1], "a chave evita")] };
    const checked = validateGradedItem(item, out);
    expect(checked.ok).toBe(false);
    if (!checked.ok) expect(checked.error[0]).toContain("critério 1");
  });

  it("recusa critério trocado ou faltando", () => {
    const trocado = { id: "i1", criteria: [result("atendido", criteria[1], "a chave evita"), result("atendido", criteria[0], "fila reentrega")] };
    expect(validateGradedItem(item, trocado).ok).toBe(false);
    const faltando = { id: "i1", criteria: [result("atendido", criteria[0], "fila reentrega")] };
    expect(validateGradedItem(item, faltando).ok).toBe(false);
  });

  it("aceita o critério copiado com o número dele na lista e devolve o texto da régua", () => {
    const evidence = ["fila reentrega", "a chave evita"];
    const numbered = { id: "i1", criteria: criteria.map((text, i) => result("atendido", `${i + 1}. ${text}`, evidence[i])) };
    const checked = validateGradedItem(item, numbered);
    expect(checked.ok && checked.value.criteria.map(({ criterion }) => criterion)).toEqual(criteria);
    const wrongNumber = { id: "i1", criteria: criteria.map((text, i) => result("atendido", `${i + 2}. ${text}`, evidence[i])) };
    expect(validateGradedItem(item, wrongNumber).ok).toBe(false);
  });

  it("aceita como evidência a opção marcada, mas não o resto do contexto", () => {
    const chosen: GradeItem = { ...item, criteria: ["Escolhe a opção 2"], context: "A fila usa disco.\n\nOpção escolhida: 2. Fila com retry" };
    const citing = (evidence: string) => validateGradedItem(chosen, { id: "i1", criteria: [result("atendido", "Escolhe a opção 2", evidence)] }).ok;
    expect(citing("Opção escolhida: 2. Fila com retry")).toBe(true);
    expect(citing("A fila usa disco.")).toBe(false);
  });

  it("devolve o padrão de erro válido", () => {
    const out = { id: "i1", criteria: [result("parcial", criteria[0], "fila reentrega"), result("atendido", criteria[1], "a chave evita")], mistake: { id: "ignora-reentrega", label: "ignora a reentrega" } };
    expect(validateGradedItem(item, out)).toEqual({ ok: true, value: { criteria: out.criteria, mistake: { id: "ignora-reentrega", label: "ignora a reentrega" }, reasoning: null } });
  });

  it("trata padrão malformado como ausente, sem gerar problema", () => {
    const out = { id: "i1", criteria: [result("atendido", criteria[0], "fila reentrega"), result("atendido", criteria[1], "a chave evita")], mistake: { id: "Com Espaço" } };
    expect(validateGradedItem(item, out)).toEqual({ ok: true, value: { criteria: out.criteria, mistake: null, reasoning: null } });
  });

  it("aceita evidência vazia quando não atendido", () => {
    const out = { id: "i1", criteria: [result("nao_atendido", criteria[0]), result("atendido", criteria[1], "a chave evita")] };
    expect(validateGradedItem(item, out).ok).toBe(true);
  });
});

describe("raciocínio do corretor", () => {
  const criteria = ["Cita reentrega", "Liga a chave ao efeito"];
  const withReasoning = { ...item, withReasoning: true };
  const parcial = [result("parcial", criteria[0], "fila reentrega"), result("atendido", criteria[1], "a chave evita")];
  const todos = [result("atendido", criteria[0], "fila reentrega"), result("atendido", criteria[1], "a chave evita")];
  const reasoning = {
    steps: [{ quote: "a fila reentrega" }, { quote: "a chave evita efeito duplo", gap: "evitar não é detectar" }],
    question: "O que a chave faz com a segunda entrega?",
  };

  it("devolve o raciocínio válido", () => {
    const checked = validateGradedItem(withReasoning, { id: "i1", criteria: parcial, reasoning });
    expect(checked).toEqual({ ok: true, value: { criteria: parcial, mistake: null, reasoning } });
  });

  it("descarta só o raciocínio quando o trecho não é literal", () => {
    const invented = { ...reasoning, steps: [{ quote: "a fila garante" }, reasoning.steps[1]] };
    const checked = validateGradedItem(withReasoning, { id: "i1", criteria: parcial, reasoning: invented });
    expect(checked).toEqual({ ok: true, value: { criteria: parcial, mistake: null, reasoning: null } });
  });

  it("descarta o raciocínio malformado sem gerar problema", () => {
    const twoGaps = { steps: [{ quote: "a fila reentrega", gap: "x" }, { quote: "a chave evita", gap: "y" }], question: null };
    expect(validateGradedItem(withReasoning, { id: "i1", criteria: parcial, reasoning: twoGaps })).toMatchObject({ ok: true, value: { reasoning: null } });
  });

  it("ignora o raciocínio quando o item não o pede", () => {
    expect(validateGradedItem(item, { id: "i1", criteria: parcial, reasoning })).toMatchObject({ ok: true, value: { reasoning: null } });
  });

  it("com todos os critérios atendidos, tira o passo fraco e a pergunta e mantém os passos", () => {
    const checked = validateGradedItem(withReasoning, { id: "i1", criteria: todos, reasoning });
    expect(checked).toMatchObject({ ok: true, value: { reasoning: { steps: [{ quote: "a fila reentrega" }, { quote: "a chave evita efeito duplo" }], question: null } } });
    if (checked.ok) expect(checked.value.reasoning?.steps.some((step) => "gap" in step)).toBe(false);
  });

  it("com critério parcial e sem passo fraco, mantém os passos sem pergunta", () => {
    const flat = { steps: [{ quote: "a fila reentrega" }], question: null };
    const checked = validateGradedItem(withReasoning, { id: "i1", criteria: parcial, reasoning: flat });
    expect(checked).toMatchObject({ ok: true, value: { reasoning: flat } });
  });

  it("o schema recusa dois passos fracos, pergunta sem passo fraco, 0 e 7 passos", () => {
    const step = { quote: "q" };
    expect(reasoningSchema.safeParse({ steps: [{ quote: "a", gap: "x" }, { quote: "b", gap: "y" }], question: null }).success).toBe(false);
    expect(reasoningSchema.safeParse({ steps: [step], question: "Por quê?" }).success).toBe(false);
    expect(reasoningSchema.safeParse({ steps: [], question: null }).success).toBe(false);
    expect(reasoningSchema.safeParse({ steps: Array.from({ length: 7 }, () => step), question: null }).success).toBe(false);
  });

  it("o schema aceita passo fraco sem pergunta", () => {
    expect(reasoningSchema.safeParse({ steps: [{ quote: "a", gap: "x" }], question: null }).success).toBe(true);
  });
});

describe("avaliação do exercício da aula", () => {
  const ref = { courseId: "sd", lessonId: "03-filas" };
  const base = {
    answer: { text: "x" },
    answeredAt: "2026-11-30T10:00:00.000Z",
    elapsedMs: null,
    status: "pendente",
    score: null,
    option: null,
    criteria: [],
    gradedBy: null,
    gradedAt: null,
  };
  const make = (id: string, itemRef: object) => assessmentSchema.parse({ ...base, id, item: itemRef });

  it("pega a primeira do exercício da aula e ignora cartões e outras aulas", () => {
    const list = [
      make("card", { target: "card", ...ref, cardId: "a" }),
      make("outra", { target: "exercise", courseId: "sd", lessonId: "01-x" }),
      make("primeira", { target: "exercise", ...ref }),
      make("segunda", { target: "exercise", ...ref }),
    ];
    expect(exerciseAssessment(list, ref)?.id).toBe("primeira");
    expect(exerciseAssessment(list.slice(0, 2), ref)).toBeUndefined();
  });

  it("exerciseGradeItem liga o raciocínio", () => {
    const lesson = { exercise: { kind: "explicar", prompt: "Por quê?", rubric: { criteria: ["c1"] } } };
    const graded = exerciseGradeItem(lesson as never, { id: "a", answer: { text: "resp" } });
    expect(graded.withReasoning).toBe(true);
  });

  it("exerciseGradeItem diz o número e o texto da opção marcada", () => {
    const lesson = { exercise: { kind: "decidir", prompt: "Qual?", context: "Cenário.", options: ["Uma", "Duas"], rubric: { criteria: ["Escolhe a opção 2"] } } };
    expect(exerciseGradeItem(lesson as never, { id: "a", answer: { option: 2, text: "resp" } }).context).toBe("Cenário.\n\nOpção escolhida: 2. Duas");
  });
});

describe("schemas de avaliação", () => {
  const followUpBase = {
    id: "a",
    item: { target: "exercise", courseId: "sd", lessonId: "03-filas" },
    answer: { text: "x" },
    answeredAt: "2026-11-30T10:00:00.000Z",
    elapsedMs: null,
    status: "corrigida",
    score: 50,
    option: null,
    criteria: [],
    gradedBy: { by: "core" },
    gradedAt: "2026-11-30T10:00:00.000Z",
  };
  const open = { steps: [{ quote: "x", gap: "g" }], question: "Por quê?" };
  const reply = { text: "porque sim", answeredAt: "2026-11-30T10:05:00.000Z", verdict: null };

  it("aceita a avaliação sem followUp, com pergunta em aberto e com reply sem veredito", () => {
    expect(assessmentSchema.safeParse(followUpBase).success).toBe(true);
    expect(assessmentSchema.safeParse({ ...followUpBase, followUp: open }).success).toBe(true);
    expect(assessmentSchema.safeParse({ ...followUpBase, followUp: { ...open, reply } }).success).toBe(true);
  });

  it("recusa reply e skipped juntos e reply sem pergunta", () => {
    expect(assessmentSchema.safeParse({ ...followUpBase, followUp: { ...open, reply, skipped: true } }).success).toBe(false);
    expect(assessmentSchema.safeParse({ ...followUpBase, followUp: { steps: [{ quote: "x" }], question: null, reply } }).success).toBe(false);
  });

  it("evidência vazia só vale para não atendido", () => {
    const base = { criterion: "c", evidence: "", justification: "j" };
    expect(criterionResultSchema.safeParse({ ...base, verdict: "nao_atendido" }).success).toBe(true);
    expect(criterionResultSchema.safeParse({ ...base, verdict: "parcial" }).success).toBe(false);
  });

  it("lê uma avaliação pendente com texto padrão", () => {
    const parsed = assessmentSchema.safeParse({
      id: "a",
      item: { target: "exercise", courseId: "sd", lessonId: "03-filas" },
      answer: {},
      answeredAt: "2026-11-30T10:00:00-03:00",
      elapsedMs: null,
      status: "pendente",
      score: null,
      option: null,
      criteria: [],
      gradedBy: null,
      gradedAt: null,
    });
    expect(parsed.success && parsed.data.answer.text).toBe("");
  });
  it("aceita a avaliação sem mistake, com null e com o padrão", () => {
    const base = {
      id: "a",
      item: { target: "exercise", courseId: "sd", lessonId: "03-filas" },
      answer: {},
      answeredAt: "2026-11-30T10:00:00.000Z",
      elapsedMs: null,
      status: "pendente",
      score: null,
      option: null,
      criteria: [],
      gradedBy: null,
      gradedAt: null,
    };
    expect(assessmentSchema.safeParse(base).success).toBe(true);
    expect(assessmentSchema.safeParse({ ...base, mistake: null }).success).toBe(true);
    expect(assessmentSchema.safeParse({ ...base, mistake: { id: "x-y", label: "L", source: "opcao" } }).success).toBe(true);
  });

  it("aceita a resposta sem certeza e recusa uma certeza desconhecida", () => {
    const base = {
      id: "a",
      item: { target: "exercise", courseId: "sd", lessonId: "03-filas" },
      answeredAt: "2026-11-30T10:00:00.000Z",
      elapsedMs: null,
      status: "pendente",
      score: null,
      option: null,
      criteria: [],
      gradedBy: null,
      gradedAt: null,
    };
    expect(assessmentSchema.safeParse({ ...base, answer: {} }).success).toBe(true);
    expect(assessmentSchema.safeParse({ ...base, answer: { confidence: "acho" } }).success).toBe(true);
    expect(assessmentSchema.safeParse({ ...base, answer: { confidence: "talvez" } }).success).toBe(false);
  });
});
