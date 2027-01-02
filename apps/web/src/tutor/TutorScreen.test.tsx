import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DirectionsResponse, OverviewResponse, TodayResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { chosenView, closedView, directionsWith, trialClosing } from "../direction/direction.test-data.ts";
import { LanguageContext } from "../language/language.ts";
import { layoutMessages } from "../layout/messages.ts";
import { tutorMessages } from "./messages.ts";
import { openingText, TutorScreen } from "./TutorScreen.tsx";

// O useChat lê os turnos com useSyncExternalStore sem snapshot de servidor, que o HTML estático exige.
vi.mock("./useChat.ts", () => ({
  useChat: () => ({ turn: undefined, send: vi.fn(), retry: vi.fn(), stop: vi.fn() }),
}));

const overview: OverviewResponse = {
  profileExists: true,
  courses: [],
  todayRemaining: 0,
  boardPending: 0,
  issues: [],
  tutor: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null },
};

const entries = [
  { at: "2026-12-11T10:00:00.000Z", role: "user" as const, text: "Quero estudar filas" },
  { at: "2026-12-11T10:00:01.000Z", role: "assistant" as const, text: "Vamos começar pela entrega pelo menos uma vez." },
];

const today: TodayResponse = {
  session: null,
  needsInterview: false,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
};
const sd: OverviewResponse["courses"][number] = {
  id: "sd", title: "Sistemas distribuídos", goal: "", lessons: [], planned: [], total: 9, done: 2, completed: [], next: null, archived: false, lastActivityAt: null,
};
type Known = { directions?: DirectionsResponse; courses?: OverviewResponse["courses"] };

function render(data: { entries: typeof entries } | undefined, profileExists = true, draft?: string, language: "pt" | "en" = "pt", { directions = directionsWith(), courses = [] }: Known = {}) {
  const client = new QueryClient();
  if (data) client.setQueryData(queryKeys.conversation, data);
  client.setQueryData(queryKeys.overview, { ...overview, profileExists, courses });
  client.setQueryData(queryKeys.directions, directions);
  client.setQueryData(queryKeys.today, { ...today, andamento: { ...today.andamento, course: courses[0] ? { id: "sd", title: "Sistemas distribuídos", done: 2, total: 9 } : null } });
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <TutorScreen ask={undefined} draft={draft} saved={undefined} />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

describe("TutorScreen", () => {
  it("enquanto a conversa carrega, diz que está abrindo", () => {
    const html = render(undefined);
    expect(html).toContain("Abrindo a conversa…");
    expect(html).not.toContain("<textarea");
  });

  it("mostra a conversa gravada e o campo de mensagem", () => {
    const html = render({ entries });
    expect(html).toContain("Quero estudar filas");
    expect(html).toContain("Vamos começar pela entrega pelo menos uma vez.");
    expect(html).toContain("<textarea");
    expect(html).not.toContain("Pergunte o que estudar hoje");
  });

  it("conversa vazia: abertura de quem já tem perfil", () => {
    expect(render({ entries: [] })).toContain("Pergunte o que estudar hoje, tire uma dúvida ou cole um link para guardar.");
  });

  it("conversa vazia antes do perfil: pede o que quer estudar e o tempo por dia", () => {
    expect(render({ entries: [] }, false)).toContain("Antes da primeira sessão, me conte o que você quer estudar");
  });

  it("primeira conversa: explica que é preciso entrar no Claude Code fora do app e voltar", () => {
    const html = render({ entries: [] }, false);
    expect(html).toContain("O orientador usa o login do Claude Code.");
    expect(html).toContain("<code>claude auth login</code>");
    expect(html).toContain("volte aqui.");
  });

  it("a instrução de login só vale para a primeira conversa e some depois de um login visto", () => {
    expect(render({ entries: [] })).not.toContain("claude auth login");
    expect(render({ entries }, false)).not.toContain("claude auth login");
    expect(openingText(false, "oauth", "pt")).not.toContain("claude auth login");
    expect(openingText(false, null, "pt")).toContain("claude auth login");
  });

  it("com direção escolhida, parte dela, do teste e do foco, mesmo sem perfil", () => {
    const html = render({ entries: [] }, false, undefined, "pt", { directions: directionsWith({ latest: chosenView(), current: chosenView() }), courses: [sd] });
    expect(html).toContain("Por onde seguimos?");
    expect(html).toContain("Sua direção é “Avaliar o trabalho de agentes”. O teste vai até 20 de dez. de 2026. O estudo em foco é “Sistemas distribuídos”, com 2 de 9 aulas concluídas.");
    expect(html).toContain("O que eu estudo hoje?");
    // Nunca viu um login: a instrução continua.
    expect(html).toContain("claude auth login");
    expect(html).not.toContain("me conte o que você quer estudar");
  });

  it("com o teste vencido, diz que a decisão está em Agora; decidido, não fala mais do prazo", () => {
    const ended = chosenView({ trialClosing: trialClosing() });
    expect(render({ entries: [] }, true, undefined, "en", { directions: directionsWith({ latest: ended, current: ended }) })).toContain("The trial ended on Dec 20, 2026; in Now you decide");
    const closed = closedView("continue");
    expect(render({ entries: [] }, true, undefined, "pt", { directions: directionsWith({ latest: closed, current: closed }) })).not.toContain("teste");
  });

  it("com perfil e sem direção, cita o foco, mas não um estudo arquivado", () => {
    expect(render({ entries: [] }, true, undefined, "pt", { courses: [sd] })).toContain("O estudo em foco é “Sistemas distribuídos”");
    expect(render({ entries: [] }, true, undefined, "pt", { courses: [{ ...sd, archived: true }] })).toContain("Pergunte o que estudar hoje");
  });

  it("só com um estudo em foco, ainda pergunta o que a pessoa quer", () => {
    expect(render({ entries: [] }, false, undefined, "pt", { courses: [sd] })).toContain("me conte o que você quer estudar");
  });

  it("começa com o rascunho vindo da rota", () => {
    expect(render({ entries: [] }, true, "Resumo do artigo")).toContain("Resumo do artigo");
  });

  it("em inglês mostra o título, a abertura, o carregamento e a caixa de mensagem em inglês", () => {
    const loading = render(undefined, true, undefined, "en");
    expect(loading).toMatch(/<h1[^>]*>Chat<\/h1>/);
    expect(loading).toContain("Opening the chat…");
    const empty = render({ entries: [] }, true, undefined, "en");
    expect(empty).toContain("Ask what to study today");
    expect(empty).toContain('placeholder="Say what you want to study or paste a link"');
    expect(empty).toContain('aria-label="Message"');
    expect(empty).toContain("Based on");
    expect(empty).toContain("profile");
    expect(empty).not.toContain("Pergunte o que estudar hoje");
    expect(empty).not.toContain("Abrindo a conversa");
  });

  it("em inglês a primeira conversa pede login no Claude Code em inglês e some depois de um login visto", () => {
    const html = render({ entries: [] }, false, undefined, "en").replaceAll("&#x27;", "'");
    expect(html).toContain("Before your first session, tell me what you want to study");
    expect(html).toContain("The tutor uses your Claude Code sign-in.");
    expect(html).toContain("<code>claude auth login</code>");
    expect(html).toContain("come back here.");
    expect(html).not.toContain("Antes da primeira sessão");
    expect(openingText(true, null, "en")).toContain("Ask what to study today");
    expect(openingText(false, "oauth", "en")).not.toContain("claude auth login");
  });
});

it.each(["pt", "en"] as const)("o título da tela é o nome dela no menu (%s)", (language) => {
  expect(tutorMessages[language].screen.title).toBe(layoutMessages[language].screens.tutor);
});
