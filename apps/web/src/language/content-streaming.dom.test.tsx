// @vitest-environment happy-dom
// Card 364: streaming estável, identidade por turno, Markdown estável e rótulos da interface fora do idioma do conteúdo.
import type { ConversationEntry } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Activity } from "../tutor/activity/Activity.tsx";
import { startTurn } from "../tutor/chat-stream.ts";
import { MessageList } from "../tutor/MessageList.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { LanguageContext } from "./language.ts";

let root: Root;
let host: HTMLElement;
let client: QueryClient;

function show(node: React.ReactNode) {
  act(() =>
    root.render(
      <LanguageContext value="en">
        <QueryClientProvider client={client}>{node}</QueryClientProvider>
      </LanguageContext>,
    ),
  );
}

function assistantParagraph(text: string): HTMLParagraphElement {
  const paragraph = [...host.querySelectorAll("p")].find((item) => item.textContent === text);
  expect(paragraph, `parágrafo "${text}"`).toBeDefined();
  return paragraph as HTMLParagraphElement;
}

const pendingStep = { id: "s1", kind: "read" as const, label: "Reading", ok: undefined };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  vi.useRealTimers();
});

it("a resposta em streaming só recebe o lang com texto suficiente e não alterna quando o texto cresce", () => {
  const turn = (startedAt: number, draft: string) => ({ ...startTurn("Quero estudar filas", 0, startedAt), draft, running: true });
  // Começo curto e ambíguo: herda o idioma da página.
  show(<MessageList entries={[]} turn={turn(1000, "Oi")} opening={null} />);
  expect(assistantParagraph("Oi").hasAttribute("lang")).toBe(false);
  // Ainda é pouco texto para travar o idioma, mesmo já reconhecível.
  show(<MessageList entries={[]} turn={turn(1000, "Sessão de teste")} opening={null} />);
  expect(assistantParagraph("Sessão de teste").hasAttribute("lang")).toBe(false);
  show(<MessageList entries={[]} turn={turn(1000, "Sessão de teste para a resposta")} opening={null} />);
  expect(assistantParagraph("Sessão de teste para a resposta").getAttribute("lang")).toBe("pt-BR");
  // O texto cresce e passa a ter mais palavras em inglês; com a trava, o lang continua o mesmo.
  const grown = "Sessão de teste para a resposta. This is the lesson and the review for your course with all the examples.";
  show(<MessageList entries={[]} turn={turn(1000, grown)} opening={null} />);
  expect(assistantParagraph(grown).getAttribute("lang")).toBe("pt-BR");
  // A mensagem do aluno também tem o próprio idioma.
  expect(host.querySelector("[class*='user']")?.getAttribute("lang")).toBe("pt-BR");
});

it("o pensamento da atividade em streaming só trava com texto suficiente e fica com o primeiro idioma reconhecido", () => {
  const start = "Vou olhar a aula com calma";
  show(<Activity steps={[]} thinking="Vou olhar" ms={0} busy startedAt={0} />);
  expect(host.querySelector("p[class*='think']")?.hasAttribute("lang")).toBe(false);
  show(<Activity steps={[]} thinking={start} ms={0} busy startedAt={0} />);
  expect(host.querySelector("p[class*='think']")?.getAttribute("lang")).toBe("pt-BR");
  const grown = `${start}. This is the lesson and the review for your course with all the examples.`;
  show(<Activity steps={[]} thinking={grown} ms={0} busy startedAt={0} />);
  expect(host.querySelector("p[class*='think']")?.getAttribute("lang")).toBe("pt-BR");
});

it.each([
  "A data do evento é importante para organizar a fila de revisão do curso e o plano de estudos.",
  "O marketing do produto precisa de um plano claro para os alunos do curso e para a revisão.",
])("resposta longa em português com início que antes travava em inglês: ao vivo e salva (%s)", (text) => {
  const startedAt = 5000;
  let seenPortuguese = false;
  for (const size of [9, 14, 24, 40, text.length]) {
    const draft = text.slice(0, size);
    show(<MessageList entries={[]} turn={{ ...startTurn("Explique a lição", 0, startedAt), draft, running: true }} opening={null} />);
    const paragraph = [...host.querySelectorAll("p")].find((item) => item.textContent === draft);
    expect(paragraph, `parágrafo "${draft}"`).toBeDefined();
    const lang = paragraph?.getAttribute("lang") ?? null;
    expect(lang).not.toBe("en-US");
    if (lang === "pt-BR") seenPortuguese = true;
    if (seenPortuguese) expect(lang).toBe("pt-BR");
  }
  expect(seenPortuguese).toBe(true);
  // Ao concluir, a entrada salva continua em português.
  const saved: ConversationEntry[] = [{ at: "2026-12-11T10:00:01.000Z", role: "assistant", text }];
  show(<MessageList entries={saved} turn={null} opening={null} />);
  expect(assistantParagraph(text).getAttribute("lang")).toBe("pt-BR");
});

it("resposta longa em inglês com professor/data não trava em português: ao vivo nunca pt-BR e salva en-US", () => {
  const text = "The professor taught data structures and algorithms in the course.";
  const startedAt = 6000;
  let seenEnglish = false;
  for (const size of [25, 40, text.length]) {
    const draft = text.slice(0, size);
    show(<MessageList entries={[]} turn={{ ...startTurn("Explain the topic", 0, startedAt), draft, running: true }} opening={null} />);
    const paragraph = [...host.querySelectorAll("p")].find((item) => item.textContent === draft);
    expect(paragraph, `parágrafo "${draft}"`).toBeDefined();
    const lang = paragraph?.getAttribute("lang") ?? null;
    expect(lang).not.toBe("pt-BR");
    if (lang === "en-US") seenEnglish = true;
    if (seenEnglish) expect(lang).toBe("en-US");
  }
  expect(seenEnglish).toBe(true);
  const saved: ConversationEntry[] = [{ at: "2026-12-11T10:00:02.000Z", role: "assistant", text }];
  show(<MessageList entries={saved} turn={null} opening={null} />);
  expect(assistantParagraph(text).getAttribute("lang")).toBe("en-US");
});

it("turno novo depois de erro ou interrupção não herda o idioma travado do turno anterior", () => {
  const startedAtA = 7000;
  const startedAtB = 9000;
  const englishThought = "I am checking the lesson and the review for your course with all the examples.";
  const englishReply = "This is the lesson and the review for your course with all the examples.";
  const turnA = { ...startTurn("Explain the lesson", 0, startedAtA), draft: englishReply, thinking: englishThought, steps: [pendingStep], running: true };
  show(<MessageList entries={[]} turn={turnA} opening={null} />);
  expect(assistantParagraph(englishReply).getAttribute("lang")).toBe("en-US");
  expect(host.querySelector("p[class*='think']")?.getAttribute("lang")).toBe("en-US");
  // O turno A falha e fica na tela; o idioma travado é inglês.
  const failedA = { ...turnA, running: false, error: { kind: "limit" as const, message: "429" } };
  show(<MessageList entries={[]} turn={failedA} opening={null} />);
  expect(assistantParagraph(englishReply).getAttribute("lang")).toBe("en-US");
  // A pergunta seguinte é um turno novo em português, no mesmo lugar da árvore.
  const portugueseThought = "Vou revisar a aula e o plano do curso com calma para explicar.";
  const portugueseReply = "A data do evento é importante para organizar a fila de revisão do curso.";
  const turnB = { ...startTurn("Explique a lição", 0, startedAtB), draft: portugueseReply, thinking: portugueseThought, steps: [pendingStep], running: true };
  show(<MessageList entries={[]} turn={turnB} opening={null} />);
  expect(assistantParagraph(portugueseReply).getAttribute("lang")).toBe("pt-BR");
  expect(host.querySelector("p[class*='think']")?.getAttribute("lang")).toBe("pt-BR");
});

it("o Markdown mantém o mesmo nó do parágrafo quando o texto cresce com o mesmo idioma", () => {
  show(<Markdown contentLanguage="pt">{"Primeiro parágrafo do texto."}</Markdown>);
  const first = host.querySelector("p");
  expect(first?.getAttribute("lang")).toBe("pt-BR");
  show(<Markdown contentLanguage="pt">{"Primeiro parágrafo do texto. Mais palavras em português chegam aqui."}</Markdown>);
  expect(host.querySelector("p")).toBe(first);
  expect(first?.textContent).toContain("Mais palavras");
});

it("o Markdown marca o conteúdo, mas os rótulos da interface (notas e botões) ficam com o idioma da página", () => {
  const html = renderToStaticMarkup(
    <LanguageContext value="en">
      <Markdown contentLanguage="pt">{"Texto em português[^1].\n\n[^1]: Nota em português."}</Markdown>
    </LanguageContext>,
  );
  expect(html).toContain('<p lang="pt-BR">Texto em português');
  expect(html).toContain(">Notes</h2>");
  expect(html).not.toMatch(/<h2[^>]*lang="pt-BR"[^>]*id="footnote-label"/);
  expect(html).not.toMatch(/<h2[^>]*id="footnote-label"[^>]*lang="pt-BR"/);
  const backref = /<a[^>]*aria-label="Back to reference 1"[^>]*>/.exec(html)?.[0] ?? "";
  expect(backref).toContain('lang="en-US"');
  expect(html).toContain('<li lang="pt-BR"');
});
