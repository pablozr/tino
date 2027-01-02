import { describe, expect, it } from "vitest";
import type { ConversationEntry } from "./conversation.types.ts";
import { openRequest } from "./open-request.rules.ts";

const at = "2026-12-10T10:00:00.000Z";
const user = (text: string): ConversationEntry => ({ at, role: "user", text });
const tutor = (text: string, over: Partial<ConversationEntry> = {}): ConversationEntry => ({ at, role: "assistant", text, ...over });
const open = (entries: ConversationEntry[], today = "2026-12-10") => openRequest({ date: "2026-12-10", entries }, today)?.text ?? null;

describe("openRequest", () => {
  it("fica aberto quando o orientador perguntou e a pessoa parou", () => {
    expect(open([user("Quero aprender inflação"), tutor("Boa. O que você já sabe?\n\nSe preferir, pode pular.")])).toBe("Quero aprender inflação");
  });

  it("volta pelas perguntas até o pedido que começou o assunto", () => {
    const entries = [user("O que é fila?"), tutor("É uma lista de espera."), user("Quero aprender inflação"), tutor("Para quê?"), user("Trabalho"), tutor("Quanto tempo por dia?")];
    expect(open(entries)).toBe("Quero aprender inflação");
  });

  it("fica aberto sem resposta, com falha ou com a resposta interrompida", () => {
    expect(open([user("Quero aprender inflação")])).toBe("Quero aprender inflação");
    expect(open([user("Quero aprender inflação"), tutor("", { error: { kind: "network", message: "x" } })])).toBe("Quero aprender inflação");
  });

  it("fecha quando a resposta não pergunta nada ou o pedido virou curso, aula ou guardado", () => {
    expect(open([user("O que é fila?"), tutor("Uma lista. Veja https://a.org/?q=fila")])).toBeNull();
    for (const target of ["course", "lesson", "saved"] as const) {
      expect(open([user("Cria o curso"), tutor("Pronto. Quer começar?", { actions: [{ verb: "created", target, label: "X" }] })])).toBeNull();
    }
  });

  it("a pergunta que só convida a seguir, depois da resposta, não deixa nada aberto", () => {
    const answer = "Hoje você tem dois itens, que somam 12 min:\n\n1. Revisão: Primeira (2 min).\n2. Aula Segunda (10 min).\n\nDepois disso, use o tempo que sobrar no seu teste.\n\nVocê já sabe qual mudança vai revisar?";
    expect(open([user("O que eu faço agora?"), tutor(answer)])).toBeNull();
  });

  it("perguntas feitas antes de explicar deixam o pedido aberto", () => {
    const questions = "Dá para estudar à parte. Antes de explicar, três perguntas rápidas:\n\n1. O que você já sabe?\n2. Onde isso pesa para você?\n3. Quer a ideia geral ou o mecanismo?\n\nSe preferir pular, explico o mecanismo.";
    expect(open([user("quero entender inflação"), tutor(questions)])).toBe("quero entender inflação");
  });

  it("gravar o perfil no meio da conversa não encerra o pedido", () => {
    expect(open([user("Quero aprender inflação"), tutor("Anotei. Começamos?", { actions: [{ verb: "created", target: "profile", label: "Perfil" }] })])).toBe("Quero aprender inflação");
  });

  it("saudação não é pedido", () => {
    expect(open([user("Oi!"), tutor("O que vamos estudar?")])).toBeNull();
    expect(open([user("Oi"), tutor("O que vamos estudar?"), user("Inflação"), tutor("Para quê?")])).toBe("Inflação");
  });

  it("vale por uma semana", () => {
    const entries = [user("Quero aprender inflação"), tutor("Para quê?")];
    expect(open(entries, "2026-12-17")).toBe("Quero aprender inflação");
    expect(open(entries, "2026-12-18")).toBeNull();
    expect(open([])).toBeNull();
  });
});
