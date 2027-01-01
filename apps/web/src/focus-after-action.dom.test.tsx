// @vitest-environment happy-dom
// Card 393 (WCAG 2.4.3): usar um controle que some ou desliga não pode deixar o foco no corpo da página.
import type { BoardCard as Card, PublicLesson, ReviewItem } from "@tino/core";
import { notifyManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BoardCard } from "./board/BoardCard.tsx";
import { SaveInterest } from "./board/SaveInterest.tsx";
import { CheckBlock } from "./lesson/CheckBlock.tsx";
import { Exercise } from "./lesson/Exercise.tsx";
import { FollowUpQuestion } from "./lesson/FollowUpQuestion.tsx";
import { ScreenHeading } from "./layout/ScreenHeading.tsx";
import { ReviewCardView } from "./review/ReviewCardView.tsx";
import { RecallPanel } from "./today/RecallPanel.tsx";
import { Composer } from "./tutor/Composer.tsx";
import { MessageList } from "./tutor/MessageList.tsx";
import { ErrorState } from "./ui/ErrorState.tsx";

vi.mock("./flags.ts", () => ({ flags: { enginePicker: false } }));

// Sob carga, o aviso do TanStack (setTimeout) chegava depois da leitura da tela: em microtarefa, sai junto com o fim do pedido.
notifyManager.setScheduler(queueMicrotask);

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let failPost: () => void;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Toda escrita fica esperando até failPost(); as leituras respondem vazio.
  vi.stubGlobal("fetch", (_url: string, init?: RequestInit) =>
    init?.method === "POST"
      ? new Promise((resolve) => { failPost = () => resolve(new Response("{}", { status: 500 })); })
      : Promise.resolve(new Response("{}", { status: 200 })));
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  vi.unstubAllGlobals();
});

const render = (node: ReactNode) => act(async () => root.render(<QueryClientProvider client={client}>{node}</QueryClientProvider>));
const button = (name: RegExp) => [...host.querySelectorAll("button")].find((b) => name.test(b.getAttribute("aria-label") ?? b.textContent ?? ""))!;
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
const settle = async () => {
  failPost();
  await act(() => vi.waitFor(() => expect(client.isMutating()).toBe(0)));
  await flush();
};

/** Enter num botão: ele tem o foco e recebe o clique. */
async function press(target: HTMLElement) {
  await act(async () => target.focus());
  expect(document.activeElement).toBe(target);
  await act(async () => target.click());
  await flush();
}

/** O foco está em `target`, e o navegador não o tira dali por o controle estar desligado. */
function expectFocus(target: Element | null) {
  expect(target).not.toBeNull();
  expect(document.activeElement).toBe(target);
  expect(target?.matches(":disabled")).toBe(false);
}

it("conversa: parar a resposta leva o foco do Parar para a caixa de mensagem", async () => {
  const composer = (running: boolean) => <Composer initialDraft="" running={running} onSend={() => {}} onStop={() => {}} />;
  await render(composer(true));
  await press(button(/^Parar/));
  await render(composer(false));
  expectFocus(host.querySelector("textarea"));
});

it("conversa: o fim da resposta não tira o foco de quem está em outro lugar", async () => {
  const screen = (running: boolean) => <><a href="#/hoje">Hoje</a><Composer initialDraft="" running={running} onSend={() => {}} onStop={() => {}} /></>;
  await render(screen(true));
  const link = host.querySelector("a")!;
  await act(async () => link.focus());
  await render(screen(false));
  expectFocus(link);
});

it("conversa: Refazer leva o foco para a caixa de mensagem", async () => {
  const onRetry = vi.fn();
  const entries = [
    { at: "2026-12-16T10:00:00.000Z", role: "user" as const, text: "Oi" },
    { at: "2026-12-16T10:00:01.000Z", role: "assistant" as const, text: "Olá" },
  ];
  await render(<><MessageList entries={entries} turn={null} opening={null} onRetry={onRetry} /><textarea id="message-input" /></>);
  await press(button(/^Refazer/));
  expect(onRetry).toHaveBeenCalledOnce();
  expectFocus(host.querySelector("textarea"));
});

it("Guardar link: o foco fica no campo enquanto envia e quando falha, e o Esc ainda fecha", async () => {
  await render(<SaveInterest />);
  await press(button(/^Guardar link/));
  const field = host.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, "https://exemplo.com");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
  await flush();
  expect(field.readOnly).toBe(true);
  expectFocus(field);
  await settle();
  expect(field.readOnly).toBe(false);
  expectFocus(field);
  await act(async () => { field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(host.querySelector("input")).toBeNull();
  expectFocus(button(/^Guardar link/));
});

it("Quadro: descartar leva o foco ao guardado seguinte, ao anterior ou ao título", async () => {
  const card = (id: string) => ({ id, kind: "saved", title: id, saved: { id, kind: "link", url: null, savedAt: "2026-12-16T10:00:00.000Z" } }) as unknown as Card;
  const board = (ids: string[]) => <><h1 tabIndex={-1}>Quadro</h1>{ids.map((id) => <BoardCard key={id} card={card(id)} column="saved" courseTitle="" inbox />)}</>;
  const discard = (id: string) => host.querySelector(`[data-saved-card="${id}"]`)!.parentElement!.querySelector("button")!;
  await render(board(["a", "b"]));
  await press(discard("a"));
  await render(board(["b"]));
  expectFocus(host.querySelector('[data-saved-card="b"]'));
  await render(board(["b", "c"]));
  await press(discard("c"));
  await render(board(["b"]));
  expectFocus(host.querySelector('[data-saved-card="b"]'));
  await press(discard("b"));
  await render(board([]));
  expectFocus(host.querySelector("h1"));
});

it("Hoje e aula: mostrar a resposta leva o foco até ela", async () => {
  await render(<RecallPanel question="O que é réplica?" answer="Uma cópia." onNext={() => {}} />);
  await press(button(/^Mostrar resposta/));
  expect(document.activeElement?.textContent).toBe("Uma cópia.");
  await render(<CheckBlock courseId="sd" lessonId="04-replicacao" check={{ question: "Quem ordena?", answer: "O líder." }} />);
  await press(button(/^Não sei ainda/));
  expect(document.activeElement?.textContent?.trim()).toBe("O líder.");
});

const lesson = { courseId: "sd", lessonId: "04-replicacao" };

it("exercício: a falha no envio deixa o foco no botão de certeza", async () => {
  const exercise = { kind: "explicar", prompt: "Explique." } as unknown as PublicLesson["exercise"];
  await render(<Exercise {...lesson} exercise={exercise} result={null} />);
  // Sem texto nem declaração, os botões de envio ficam desabilitados.
  await press(host.querySelector<HTMLElement>('input[type="checkbox"]')!);
  const sure = button(/^Tenho certeza/);
  await press(sure);
  expect(sure.getAttribute("aria-disabled")).toBe("true");
  expectFocus(sure);
  await settle();
  expect(sure.getAttribute("aria-disabled")).toBe("false");
  expectFocus(sure);
});

it("pergunta do raciocínio: enviando, os botões guardam o foco e não enviam de novo", async () => {
  const onSkip = vi.fn();
  await render(<FollowUpQuestion question="Por quê?" draftKey="x" pending onSend={() => {}} onSkip={onSkip} />);
  const skip = [...host.querySelectorAll("button")].at(-1)!;
  await press(skip);
  expect(onSkip).not.toHaveBeenCalled();
  expectFocus(skip);
});

it("revisão: a falha no envio deixa o foco na opção ou no botão de certeza", async () => {
  const card = { id: "c1", kind: "selecao", prompt: "Qual?", options: ["Um", "Dois"], status: "pending" } as ReviewItem["cards"][number];
  const item = { id: "r", kind: "review", title: "Revisão", minutes: 5, status: "pending", lessonRef: lesson, cards: [card] } as ReviewItem;
  await render(<ReviewCardView card={card} item={item} result={undefined} isLast onAnswered={() => {}} onNext={() => {}} />);
  const option = host.querySelector<HTMLElement>("[role=radio]")!;
  await press(option);
  await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "1", code: "Digit1", altKey: true })); });
  await flush();
  expectFocus(option);
  await settle();
  expectFocus(option);
  await press(button(/^Tenho certeza/));
  expectFocus(button(/^Tenho certeza/));
  await settle();
  expectFocus(button(/^Tenho certeza/));
});

it("Tentar de novo: o foco vai para o título da tela, também quando ela é trocada ao carregar", async () => {
  const onRetry = vi.fn();
  await render(<div><ScreenHeading title="Estudo" /><ErrorState message="Falhou" onRetry={onRetry} /></div>);
  await press(button(/^Tentar de novo/));
  expect(onRetry).toHaveBeenCalledOnce();
  expectFocus(host.querySelector("h1"));
  await render(<section><ScreenHeading title="Sistemas distribuídos" /></section>);
  expect(host.querySelector("h1")?.textContent).toBe("Sistemas distribuídos");
  expectFocus(host.querySelector("h1"));
});
