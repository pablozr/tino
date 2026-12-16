import { describe, expect, it } from "vitest";
import { contentLang, contentLanguage, detectContentLanguage, stickyContentLanguage } from "./content-language.ts";

describe("idioma do conteúdo pelo próprio texto (card 364)", () => {
  it.each([
    "Sistemas distribuídos",
    "Introdução",
    "Consistência",
    "Filas e idempotência",
    "Replicação com líder",
    "Idempotência",
    "Sessão de teste: próxima aula.",
    "Sessão montada pelo app: revisão do dia e a próxima aula de Sistemas distribuídos.",
    "Modo de teste. Esta resposta mostra os blocos ricos do chat.",
    "Função pura",
    "Mesma entrada, mesma saída",
    "Algo além do valor devolvido",
    "Ação de exemplo (modo de teste)",
    "Ideia-chave: separe o que calcula do que age no mundo.",
    "funções puras",
    "Leu a aula",
    "Buscou nas suas notas",
    "Quero estudar filas",
    "Vamos começar pela entrega pelo menos uma vez.",
    "O que é idempotência?",
    "Você faltou 3 dias seguidos na semana retrasada.",
    "Revisão: Replicação com líder",
    "Aula 04 · como o líder confirma escritas e como as réplicas podem atrasar",
    "Próximo na trilha: Quórum · Sistemas distribuídos",
    "Arquitetura hexagonal",
    "Explicação do conceito de consenso e de eleição de líder.",
    "O leader grava o log e envia ao follower.",
    // Casos do parecer do card 364: palavras compartilhadas e empréstimos não podem virar inglês.
    "Fim do prazo do projeto",
    "A data do evento",
    "Data do evento",
    "O marketing do produto",
    "Marketing do produto",
    "Ranking do curso",
    "Briefing do cliente",
    "Diretrizes do projeto",
    "Prazo do aluno",
    "O plano do curso",
    "A aula do professor",
    "Teste de mesa no papel",
    "Os alunos estudam grafos",
  ])("português: %s", (text) => {
    expect(detectContentLanguage(text)).toBe("pt");
  });

  it.each([
    "Distributed systems",
    "Introduction",
    "Consistency",
    "Queues and idempotency",
    "Leader replication",
    "Pure function",
    "Same input, same output",
    "Something beyond the returned value",
    "Key idea: separate what computes from what acts on the world.",
    "test functions",
    "Read the lesson",
    "Searched your notes",
    "I want to study queues",
    "Let's start with at least once delivery.",
    "What is idempotency?",
    "Repeat without changing the result.",
    "You missed 3 days in a row in the last 14 days.",
    "Review: Leader replication",
    "Lesson 04 · how the leader confirms writes and how replicas can lag",
    "Session put together by the app: today's review and the next lesson from Sistemas distribuídos.",
    "Next on the learning path: Quorum · Sistemas distribuídos",
    "Hexagonal architecture",
    "Explanation of consensus and leader election.",
    "Write the lesson \"Saga\" for the course Sistemas distribuídos",
    // Inglês curto real, para a correção não virar o erro contrário.
    "The data is ready",
    "Do not do that",
    "Check the result",
    "Ranking of the results",
    "The marketing plan",
    "Write a function",
    "The professor collected the data.",
    "The professor taught data structures and algorithms in the course.",
  ])("inglês: %s", (text) => {
    expect(detectContentLanguage(text)).toBe("en");
  });

  it.each([
    "",
    "SQL",
    "Kafka",
    "Backpressure",
    "Cache",
    "Outbox",
    "Saga",
    "Hexagonal",
    "Consenso",
    "Consensus",
    "Quorum",
    "Aula 03",
    "Data",
    "Data model",
    "Data structures",
    "Do it",
    "Marketing plan",
    "Test",
    "Code",
    // Palavras de grafia igual em inglês e português não podem puxar a frase para o português.
    "The professor taught data structures.",
    "Professor Smith teaches data structures.",
    "Professor teaches data structures.",
    // "show" é empréstimo usado nos dois idiomas: fica neutro.
    "Show me the data",
  ])("curto, nome próprio ou termo técnico fica sem marca: %s", (text) => {
    expect(detectContentLanguage(text)).toBeUndefined();
    expect(contentLang(text)).toBeUndefined();
  });

  it("título curto usa o texto maior do mesmo curso como pista", () => {
    const portuguese = ["Sistemas distribuídos", "Introdução", "Consistência", "Filas e idempotência"];
    const english = ["Distributed systems", "Introduction", "Consistency", "Queues and idempotency"];
    expect(contentLanguage("Consenso", ...portuguese)).toBe("pt");
    expect(contentLanguage("Consenso", ...english)).toBe("en");
    // Um título que já tem idioma próprio não muda pela pista do curso.
    expect(contentLanguage("Introduction", ...portuguese)).toBe("en");
    expect(contentLanguage("Introdução", ...english)).toBe("pt");
  });

  it.each([
    ["pt", "```ts\nconst value = getValue();\n```\n\nIsto explica o conceito de fila e de entrega."],
    ["pt", "Use `const total = items.length` para calcular o total da fila."],
    ["pt", "```sql\nselect id, name from users where active = 1 order by name;\n```\n\nA consulta devolve os alunos ativos do curso."],
    ["pt", "```python\ndef compute(items):\n    return len(items)\n```\n\nO conceito de função pura fica claro neste exemplo."],
    ["pt", "```json\n{\"name\": \"value\", \"items\": []}\n```\n\nOs dados acima mostram a fila de entrega do curso."],
    ["en", "Write a function:\n```ts\nconst fila = 1;\n```"],
    ["en", "Run `npm run build` and check the result of the lesson."],
  ])("o código não decide o idioma da prosa (%s): %s", (expected, text) => {
    expect(detectContentLanguage(text)).toBe(expected);
  });

  it("bloco de código sem prosa fica sem marca", () => {
    expect(detectContentLanguage("```sql\nselect id, name from users where active = 1;\n```")).toBeUndefined();
  });

  it("devolve a tag de idioma ou nada para herdar", () => {
    expect(contentLang("Sistemas distribuídos")).toBe("pt-BR");
    expect(contentLang("Distributed systems")).toBe("en-US");
    expect(contentLang("Kafka")).toBeUndefined();
  });

  it("no streaming só trava com texto suficiente e depois não alterna", () => {
    const start = "Sistemas distribuídos explicados de forma clara";
    const end = `${start}. This is the lesson and the review for your course with all the examples.`;
    expect(detectContentLanguage(start)).toBe("pt");
    expect(detectContentLanguage(end)).toBe("en");
    // Pouco texto ainda não trava: nem uma palavra nem duas.
    expect(stickyContentLanguage(undefined, "Oi")).toBeUndefined();
    expect(stickyContentLanguage(undefined, "Sistemas distribuídos")).toBeUndefined();
    expect(stickyContentLanguage(undefined, start)).toBe("pt");
    expect(stickyContentLanguage("pt", end)).toBe("pt");
  });

  it.each([
    "A data do evento é importante para organizar a fila de revisão do curso.",
    "O marketing do produto precisa de um plano claro para os alunos do curso.",
  ])("início que antes travava em inglês fica em português no streaming e no texto salvo: %s", (text) => {
    expect(detectContentLanguage(text)).toBe("pt");
    let locked;
    for (let size = 1; size <= text.length; size += 1) {
      locked = stickyContentLanguage(locked, text.slice(0, size));
      expect(locked).not.toBe("en");
    }
    expect(locked).toBe("pt");
  });

  it("início em inglês com professor/data nunca trava em português no streaming", () => {
    const text = "The professor taught data structures and algorithms in the course.";
    expect(detectContentLanguage(text)).toBe("en");
    let locked;
    for (let size = 1; size <= text.length; size += 1) {
      locked = stickyContentLanguage(locked, text.slice(0, size));
      expect(locked).not.toBe("pt");
    }
    expect(locked).toBe("en");
  });
});
