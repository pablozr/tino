// @vitest-environment happy-dom
// Card 364: a resposta em streaming não alterna o idioma enquanto chega, e o Markdown não marca os rótulos da interface.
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
});

it("a resposta em streaming ganha o lang uma vez e não alterna quando o texto cresce", () => {
  const turn = (draft: string) => ({ ...startTurn("Quero estudar filas", 0, 0), draft, running: true });
  // Começo curto e ambíguo: herda o idioma da página.
  show(<MessageList entries={[]} turn={turn("Oi")} opening={null} />);
  expect(assistantParagraph("Oi").hasAttribute("lang")).toBe(false);
  // Com evidência de português, recebe pt-BR.
  show(<MessageList entries={[]} turn={turn("Sessão de teste")} opening={null} />);
  expect(assistantParagraph("Sessão de teste").getAttribute("lang")).toBe("pt-BR");
  // O texto cresce e passa a ter mais palavras em inglês; com a trava, o lang continua o mesmo.
  const grown = "Sessão de teste. This is the lesson and the review for your course with all the examples.";
  show(<MessageList entries={[]} turn={turn(grown)} opening={null} />);
  expect(assistantParagraph(grown).getAttribute("lang")).toBe("pt-BR");
  // A mensagem do aluno também tem o próprio idioma.
  expect(host.querySelector("[class*='user']")?.getAttribute("lang")).toBe("pt-BR");
});

it("o pensamento da atividade em streaming também fica com o primeiro idioma reconhecido", () => {
  show(<Activity steps={[]} thinking="Vou olhar a aula." ms={0} busy={false} startedAt={0} />);
  expect(host.querySelector("p[class*='think']")?.getAttribute("lang")).toBe("pt-BR");
  const grown = "Vou olhar a aula. This is the lesson and the review for your course with all the examples.";
  show(<Activity steps={[]} thinking={grown} ms={0} busy={false} startedAt={0} />);
  expect(host.querySelector("p[class*='think']")?.getAttribute("lang")).toBe("pt-BR");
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
