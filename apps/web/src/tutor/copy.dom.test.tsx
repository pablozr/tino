// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { Markdown } from "../ui/Markdown.tsx";
import { LoginSteps } from "./LoginSteps.tsx";
import { MessageList } from "./MessageList.tsx";
import { startTurn } from "./chat-stream.ts";
import { chatComponents } from "./rich/chat-components.tsx";
import { RichCard } from "./rich/RichCard.tsx";

const FAILED = {
  pt: "Não deu para copiar. Selecione o texto e copie à mão.",
  en: "Couldn't copy. Select the text and copy it by hand.",
} as const;

const saved = [{ at: "2026-05-01T10:00:01.000Z", role: "assistant" as const, text: "Resposta completa da IA" }];
const signedOut = { ...startTurn("x", 0, 0), running: false, error: { kind: "auth" as const, message: "401" } };
const code = "```ts\nconst segredo = 42;\n```";
const table = "| a | b |\n| - | - |\n| 1 | 2 |";

type Scenario = {
  name: string;
  node: () => ReactNode;
  action: Record<"pt" | "en", string>;
  done: Record<"pt" | "en", string>;
  clipboard: string;
  keeps: string;
};

const scenarios: Scenario[] = [
  {
    name: "mensagem do chat",
    node: () => <MessageList entries={saved} turn={null} opening={null} />,
    action: { pt: "Copiar", en: "Copy" },
    done: { pt: "Copiado", en: "Copied" },
    clipboard: "Resposta completa da IA",
    keeps: "Resposta completa da IA",
  },
  {
    name: "resposta que não foi salva",
    node: () => <MessageList entries={[]} turn={{ ...startTurn("x", 0, 0), running: false, text: "Resposta sem gravar", unsaved: true }} opening={null} />,
    action: { pt: "Copiar", en: "Copy" },
    done: { pt: "Copiado", en: "Copied" },
    clipboard: "Resposta sem gravar",
    keeps: "Resposta sem gravar",
  },
  {
    name: "passos de login",
    node: () => <MessageList entries={[]} turn={signedOut} opening={null} />,
    action: { pt: "Copiar o comando", en: "Copy the command" },
    done: { pt: "Comando copiado", en: "Command copied" },
    clipboard: "claude auth login",
    keeps: "claude auth login",
  },
  {
    name: "passos de login na correção",
    node: () => <LoginSteps />,
    action: { pt: "Copiar o comando", en: "Copy the command" },
    done: { pt: "Comando copiado", en: "Command copied" },
    clipboard: "claude auth login",
    keeps: "claude auth login",
  },
  {
    name: "bloco de código",
    node: () => <Markdown components={chatComponents(code, false)}>{code}</Markdown>,
    action: { pt: "Copiar", en: "Copy" },
    done: { pt: "Copiado", en: "Copied" },
    clipboard: "const segredo = 42;",
    keeps: "const segredo = 42;",
  },
  {
    name: "cartão rico",
    node: () => (
      <RichCard title="Tabela" icon="board" copyText={table}>
        <p>Conteúdo visível do cartão</p>
      </RichCard>
    ),
    action: { pt: "Copiar", en: "Copy" },
    done: { pt: "Copiado", en: "Copied" },
    clipboard: table,
    keeps: "Conteúdo visível do cartão",
  },
];

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function render(node: ReactNode, language: "pt" | "en") {
  act(() => root.render(<LanguageContext value={language}>{node}</LanguageContext>));
}

function button(label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll<HTMLButtonElement>("button")].find((candidate) => candidate.textContent?.trim() === label);
  expect(found).toBeDefined();
  return found!;
}

async function click(target: HTMLButtonElement) {
  await act(async () => target.click());
}

function statusWith(text: string): HTMLElement | undefined {
  return [...host.querySelectorAll<HTMLElement>('[role="status"]')].find((status) => status.textContent === text);
}

const cases = scenarios.flatMap((scenario) => (["pt", "en"] as const).map((language) => ({ scenario, language })));

describe("cópia na conversa e nos blocos ricos (card 404)", () => {
  it.each(cases)("avisa quando o Windows recusa copiar: $scenario.name ($language)", async ({ scenario, language }) => {
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("negado"));
    render(scenario.node(), language);

    const target = button(scenario.action[language]);
    await click(target);

    expect(writeText).toHaveBeenLastCalledWith(scenario.clipboard);
    expect(target.textContent?.trim()).toBe(scenario.action[language]);
    expect(target.disabled).toBe(false);
    expect(host.textContent).not.toContain(scenario.done[language]);
    const notice = statusWith(FAILED[language]);
    expect(notice).toBeDefined();
    expect(notice?.classList.contains("sr-only")).toBe(false);
    expect(host.textContent).toContain(scenario.keeps);
  });

  it.each(cases)("confirma a cópia e mantém o texto: $scenario.name ($language)", async ({ scenario, language }) => {
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValueOnce();
    render(scenario.node(), language);

    const target = button(scenario.action[language]);
    await click(target);

    expect(writeText).toHaveBeenLastCalledWith(scenario.clipboard);
    expect(target.textContent?.trim()).toBe(scenario.done[language]);
    expect(host.textContent).not.toContain(FAILED[language]);
    expect(host.textContent).toContain(scenario.keeps);
  });

  it("depois de uma recusa, tentar de novo com sucesso troca o aviso por Copiado", async () => {
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("negado")).mockResolvedValueOnce();
    render(scenarios[0]!.node(), "pt");

    const target = button("Copiar");
    await click(target);
    expect(statusWith(FAILED.pt)).toBeDefined();

    await click(target);
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(target.textContent?.trim()).toBe("Copiado");
    expect(statusWith(FAILED.pt)).toBeUndefined();
    expect(host.textContent).toContain("Resposta completa da IA");
  });
});
