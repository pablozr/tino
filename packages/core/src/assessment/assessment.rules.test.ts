import { describe, expect, it } from "vitest";
import { assessmentId, checkOption, combineScore, isBlankAnswer, lastCardAssessment, normalizeSpaces, scoreFromCriteria, validateGradedItem } from "./assessment.rules.ts";
import { assessmentSchema, criterionResultSchema } from "./assessment.schema.ts";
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
    expect(validateGradedItem(item, out)).toEqual({ ok: true, value: { criteria: out.criteria, mistake: null } });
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

  it("devolve o padrão de erro válido", () => {
    const out = { id: "i1", criteria: [result("parcial", criteria[0], "fila reentrega"), result("atendido", criteria[1], "a chave evita")], mistake: { id: "ignora-reentrega", label: "ignora a reentrega" } };
    expect(validateGradedItem(item, out)).toEqual({ ok: true, value: { criteria: out.criteria, mistake: { id: "ignora-reentrega", label: "ignora a reentrega" } } });
  });

  it("trata padrão malformado como ausente, sem gerar problema", () => {
    const out = { id: "i1", criteria: [result("atendido", criteria[0], "fila reentrega"), result("atendido", criteria[1], "a chave evita")], mistake: { id: "Com Espaço" } };
    expect(validateGradedItem(item, out)).toEqual({ ok: true, value: { criteria: out.criteria, mistake: null } });
  });

  it("aceita evidência vazia quando não atendido", () => {
    const out = { id: "i1", criteria: [result("nao_atendido", criteria[0]), result("atendido", criteria[1], "a chave evita")] };
    expect(validateGradedItem(item, out).ok).toBe(true);
  });
});

describe("schemas de avaliação", () => {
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
