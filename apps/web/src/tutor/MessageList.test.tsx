import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { MessageList } from "./MessageList.tsx";
import { startTurn } from "./chat-stream.ts";

function renderEn(node: ReactNode) {
  return renderToStaticMarkup(<LanguageContext value="en">{node}</LanguageContext>).replaceAll("&#x27;", "'");
}

function renderIn(language: "pt" | "en", node: ReactNode) {
  return renderToStaticMarkup(<LanguageContext value={language}>{node}</LanguageContext>).replaceAll("&#x27;", "'");
}

const errorMessages = {
  pt: {
    reasons: {
      network: "sem conexão com o provedor",
      invalid: "a resposta não pôde ser usada",
      timeout: "a resposta demorou demais",
      unknown: "algo deu errado",
    },
    none: (reason: string) => `O orientador não respondeu: ${reason}.`,
    partial: (reason: string) => `A resposta parou no meio: ${reason}.`,
    session: "A sessão de hoje continua disponível.",
    retry: "Tentar de novo",
  },
  en: {
    reasons: {
      network: "no connection to the provider",
      invalid: "the reply couldn't be used",
      timeout: "the reply took too long",
      unknown: "something went wrong",
    },
    none: (reason: string) => `The tutor didn't reply: ${reason}.`,
    partial: (reason: string) => `The reply stopped halfway: ${reason}.`,
    session: "Today's session is still available.",
    retry: "Try again",
  },
} as const;

const renderedErrorCases = (["pt", "en"] as const).flatMap((language) =>
  (["network", "invalid", "timeout", "unknown"] as const).flatMap((kind) =>
    (["antes", "meio"] as const).map((position) => ({
      language, kind, position, mid: position === "meio",
      label: `${kind} ${position} (${language})`,
    })),
  ),
);

const entries = [
  { at: "2026-05-01T10:00:00.000Z", role: "user" as const, text: "Oi" },
  { at: "2026-05-01T10:00:01.000Z", role: "assistant" as const, text: "Olá" },
];

describe("MessageList", () => {
  it("mostra as entradas gravadas e a abertura quando não há conversa", () => {
    const html = renderToStaticMarkup(<MessageList entries={entries} turn={null} opening="Conte o que quer estudar." />);
    expect(html).toContain("Oi");
    expect(html).toContain("Olá");
    expect(html).toContain("Conte o que quer estudar.");
  });

  it("durante o turno não repete a mensagem já gravada e mostra o bloco Pensando", () => {
    const turn = startTurn("Nova pergunta", 0, 0);
    const html = renderToStaticMarkup(<MessageList entries={[{ ...entries[0]!, text: "Nova pergunta" }]} turn={turn} opening={null} />);
    expect(html.match(/Nova pergunta/g)).toHaveLength(1);
    expect(html).toContain("Pensando…");
  });

  it("explica o erro do orientador em pt-BR", () => {
    const turn = { ...startTurn("x", 0, 0), running: false, error: { kind: "limit" as const, message: "429" } };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={turn} opening={null} />);
    expect(html).toContain("O orientador não respondeu: um limite ou um problema de cobrança.");
  });

  it.each(["turno", "histórico"])("erro de primeiro login no %s mostra só a orientação", (source) => {
    const diagnostic = "Not logged in · Please run /login";
    const error = { kind: "auth" as const, message: diagnostic };
    const turn = { ...startTurn("Oi", 0, 0), running: false, text: diagnostic, error };
    const saved = [entries[0]!, { ...entries[1]!, text: diagnostic, error }];
    const html = renderToStaticMarkup(
      <MessageList entries={source === "histórico" ? saved : []} turn={source === "turno" ? turn : null} opening={null} onRetry={() => {}} />,
    );
    expect(html).not.toContain(diagnostic);
    expect(html).not.toMatch(/sessão|O orientador não respondeu|A resposta parou no meio/);
    expect(html.match(/Entre na sua conta do Claude Code/g)).toHaveLength(1);
    expect(html).toContain("<ol>");
    expect(html).toContain("Abra o Terminal.");
    expect(html).toContain("<code>claude auth login</code>");
    expect(html).toContain("Entre no navegador com a conta da sua assinatura.");
    expect(html).toContain("Volte ao Tino e clique em <strong>Tentar de novo</strong>.");
    expect(html.match(/Abra o Terminal/g)).toHaveLength(1);
    expect(html).toContain("Copiar o comando</button>");
    expect(html).toContain("Tentar de novo</button>");
  });

  it("erro de login: diz o que fazer se o comando não existir e oferece copiar o comando", () => {
    const turn = { ...startTurn("x", 0, 0), running: false, error: { kind: "auth" as const, message: "401" } };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={turn} opening={null} onRetry={() => {}} />);
    expect(html).toContain("instale o Claude Code: no PowerShell, execute <code>irm https://claude.ai/install.ps1 | iex</code> e repita o passo 2.");
    expect(html).toMatch(/<button type="button"[^>]*>.*Copiar o comando<\/button>/);
  });

  it("os passos de login só aparecem no erro de login", () => {
    const saved = [entries[0]!, { ...entries[1]!, error: { kind: "auth" as const, message: "401" } }];
    expect(renderToStaticMarkup(<MessageList entries={saved} turn={null} opening={null} />)).toContain("claude auth login");
    expect(renderToStaticMarkup(<MessageList entries={entries} turn={null} opening={null} />)).not.toContain("claude auth login");
    const ok = { ...startTurn("x", 0, 0), running: false, draft: "Resposta pronta aqui" };
    const done = renderToStaticMarkup(<MessageList entries={[]} turn={ok} opening={null} />);
    expect(done).toContain("Resposta pronta aqui");
    expect(done).not.toContain("claude auth login");
    expect(done).not.toContain("Falta entrar");
    const limit = { ...startTurn("x", 0, 0), running: false, error: { kind: "limit" as const, message: "429" } };
    expect(renderToStaticMarkup(<MessageList entries={[]} turn={limit} opening={null} />)).not.toContain("claude auth login");
  });

  it("sem o campo engine, nada do motor aparece (como hoje) (card 207)", () => {
    const html = renderToStaticMarkup(<MessageList entries={entries} turn={null} opening={null} />);
    expect(html).not.toContain("via ");
    expect(html).not.toContain("Respondido por");
  });

  it("com o campo engine, mostra o motor discreto e o leitor de tela lê a frase inteira (card 207)", () => {
    const withEngine = [entries[0]!, { ...entries[1]!, engine: "codex" }];
    const html = renderToStaticMarkup(<MessageList entries={withEngine} turn={null} opening={null} />);
    expect(html).toContain('<span aria-hidden="true">via Codex</span><span class="sr-only">Respondido por Codex</span>');
    expect(html.match(/Respondido por/g)).toHaveLength(1);
    const unknown = renderToStaticMarkup(<MessageList entries={[{ ...entries[1]!, engine: "outro-motor" }]} turn={null} opening={null} />);
    expect(unknown).toContain("Respondido por outro-motor");
  });

  it("entrada antiga sem activity não mostra bloco de atividade", () => {
    const html = renderToStaticMarkup(<MessageList entries={entries} turn={null} opening={null} />);
    expect(html).not.toContain("Pensou");
    expect(html).not.toContain("<details");
  });

  it("entrada com activity mostra o resumo recolhido", () => {
    const withActivity = [entries[0]!, { ...entries[1]!, activity: { ms: 3000, steps: [{ kind: "read" as const, label: "Leu a aula", ok: true, ms: 100 }] } }];
    const html = renderToStaticMarkup(<MessageList entries={withActivity} turn={null} opening={null} />);
    expect(html).toContain("Pensou por 3 s · leu 1 arquivo");
  });

  it("Refazer só aparece na última resposta e com o turno parado", () => {
    const two = [...entries, { at: "2026-05-01T10:01:00.000Z", role: "user" as const, text: "Mais" }, { at: "2026-05-01T10:01:01.000Z", role: "assistant" as const, text: "Claro" }];
    const html = renderToStaticMarkup(<MessageList entries={two} turn={null} opening={null} onRetry={() => {}} />);
    expect(html.match(/Refazer/g)).toHaveLength(1);
    expect(html.match(/Copiar/g)).toHaveLength(2);
    const running = renderToStaticMarkup(<MessageList entries={two} turn={startTurn("x", 4, 0)} opening={null} onRetry={() => {}} />);
    expect(running).not.toContain("Refazer");
  });

  it("mostra o parcial, o motivo da falha e Tentar de novo, sem cursor ativo", () => {
    const failed = { ...startTurn("x", 0, 0), running: false, draft: "Resposta parcial", error: { kind: "network" as const, message: "conexão caiu" } };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={failed} opening={null} onRetry={() => {}} />);
    expect(html).toContain("Resposta parcial");
    expect(html).toContain("A resposta parou no meio: sem conexão com o provedor.");
    expect(html).toContain("Tentar de novo");
    expect(html).not.toContain("streaming");
    const running = renderToStaticMarkup(<MessageList entries={[]} turn={{ ...failed, running: true }} opening={null} onRetry={() => {}} />);
    expect(running).not.toContain("Tentar de novo");
  });

  it("mostra o parcial interrompido e permite repetir a pergunta", () => {
    const stopped = { ...startTurn("x", 0, 0), running: false, interrupted: true, draft: "Começo da resposta" };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={stopped} opening={null} onRetry={() => {}} />);
    expect(html).toContain("Começo da resposta");
    expect(html).toContain("Interrompido");
    expect(html).toContain("Tentar de novo");
    expect(html).not.toContain("streaming");
  });

  it("mostra a marca da resposta interrompida quando reabre a conversa gravada", () => {
    const saved = [entries[0]!, { ...entries[1]!, text: "Começo da resposta", error: { kind: "unknown" as const, message: "Resposta interrompida." } }];
    const html = renderToStaticMarkup(<MessageList entries={saved} turn={null} opening={null} onRetry={() => {}} />);
    expect(html).toContain("Começo da resposta");
    expect(html).toContain("Interrompido");
    expect(html).toContain("Tentar de novo");
    expect(html).not.toContain("algo deu errado");
  });

  it("a lista não é região viva; só o aviso pequeno é, e ele não repete o texto", () => {
    const turn = { ...startTurn("x", 0, 0), draft: "Funções puras são", thinking: "pensando", steps: [{ id: "1", kind: "read" as const, label: "Leu a aula" }] };
    const html = renderToStaticMarkup(<MessageList entries={entries} turn={turn} opening={null} />);
    expect(html).not.toContain("aria-live");
    expect(html.match(/role="status"/g)).toHaveLength(1);
    const status = /<p role="status" class="sr-only">([^<]*)<\/p>/.exec(html)?.[1];
    expect(status).toBe("O orientador está respondendo.");
  });

  it("marca a resposta em andamento como ocupada, e só ela", () => {
    const running = renderToStaticMarkup(<MessageList entries={entries} turn={startTurn("x", 2, 0)} opening={null} />);
    expect(running.match(/aria-busy="true"/g)).toHaveLength(1);
    const done = renderToStaticMarkup(<MessageList entries={entries} turn={{ ...startTurn("x", 2, 0), running: false, text: "Pronto" }} opening={null} />);
    expect(done).not.toContain("aria-busy");
    expect(done).toContain("Resposta pronta.");
  });

  it("durante o rascunho aplica a classe do cursor", () => {
    const turn = { ...startTurn("x", 0, 0), draft: "Ol" };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={turn} opening={null} />);
    expect(html).toContain("streaming");
    expect(html).toContain("Ol");
  });

  it("em inglês mostra a abertura, quem respondeu, Copiar e Refazer em inglês", () => {
    const withEngine = [entries[0]!, { ...entries[1]!, engine: "codex" }];
    const html = renderEn(<MessageList entries={withEngine} turn={null} opening="Tell me what you want to study." onRetry={() => {}} />);
    expect(html).toContain("Write a message");
    expect(html).toContain('<span aria-hidden="true">via Codex</span><span class="sr-only">Answered by Codex</span>');
    expect(html).toContain("Copy");
    expect(html).toContain("Redo");
    expect(html).not.toContain("Respondido por");
    expect(html).not.toContain("Refazer");
    expect(html).not.toContain("Escrever mensagem");
  });

  it("em inglês explica o erro e os passos de login no idioma escolhido", () => {
    const failed = { ...startTurn("x", 0, 0), running: false, draft: "Partial reply", error: { kind: "network" as const, message: "conexão caiu" } };
    const html = renderEn(<MessageList entries={[]} turn={failed} opening={null} onRetry={() => {}} />);
    expect(html).toContain("The reply stopped halfway: no connection to the provider.");
    expect(html).toContain("Today's session is still available.");
    expect(html).toContain("Try again");
    expect(html).not.toContain("A resposta parou no meio");

    const auth = { ...startTurn("x", 0, 0), running: false, error: { kind: "auth" as const, message: "401" } };
    const login = renderEn(<MessageList entries={[]} turn={auth} opening={null} onRetry={() => {}} />);
    expect(login).toContain("Sign in to your Claude Code account to continue.");
    expect(login).toContain("Open Terminal.");
    expect(login).toContain("Run <code>claude auth login</code>.");
    expect(login).toContain("click <strong>Try again</strong>.");
    expect(login).toContain("Copy the command</button>");
    expect(login).not.toContain("Entre na sua conta");
  });

  it.each(renderedErrorCases)("mostra ao aluno o erro $label em texto localizado e permite tentar de novo", ({ language, kind, position, mid }) => {
    const text = mid ? "Começo da resposta" : "";
    const entries = [
      { at: "2026-05-01T10:00:00.000Z", role: "user" as const, text: "Oi" },
      { at: "2026-05-01T10:00:01.000Z", role: "assistant" as const, text, error: { kind, message: "detalhe privado do servidor" } },
    ];
    const html = renderIn(language, <MessageList entries={entries} turn={null} opening={null} onRetry={() => {}} />);
    const t = errorMessages[language];
    const reason = t.reasons[kind];
    const message = mid ? t.partial(reason) : t.none(reason);
    expect(html).toContain(message);
    expect(html).toContain(t.session);
    expect(html).toContain(t.retry);
    expect(html).not.toContain("detalhe privado do servidor");
    if (mid) expect(html).toContain(text);
    if (language === "en") expect(html).not.toContain(errorMessages.pt.reasons[kind]);
    else expect(html).not.toContain(errorMessages.en.reasons[kind]);
  });

  it("em inglês a região viva e o parcial interrompido falam inglês", () => {
    const live = renderEn(<MessageList entries={entries} turn={startTurn("x", 2, 0)} opening={null} />);
    expect(live).toMatch(/role="status" class="sr-only">The tutor is replying\.</);
    const stopped = renderEn(<MessageList entries={[]} turn={{ ...startTurn("x", 0, 0), running: false, interrupted: true, draft: "Partial" }} opening={null} onRetry={() => {}} />);
    expect(stopped).toContain("Interrupted");
    expect(stopped).toContain("Try again");
  });
});

describe("pergunta salva sem resposta", () => {
  const orphan = [entries[0]!];

  it("diz que ficou sem resposta e oferece tentar de novo, sem repetir a pergunta", () => {
    const html = renderToStaticMarkup(<MessageList entries={orphan} turn={null} opening={null} onRetry={() => {}} />);
    expect(html).toContain("Ficou sem resposta.");
    expect(html).toContain("Tentar de novo");
    expect(html.match(/>Oi</g)).toHaveLength(1);
  });

  it("não aparece com a resposta em andamento, aqui ou em outra aba", () => {
    const elsewhere = renderToStaticMarkup(<MessageList entries={orphan} turn={null} opening={null} answering onRetry={() => {}} />);
    expect(elsewhere).toContain("O orientador ainda está respondendo.");
    expect(elsewhere).not.toContain("Ficou sem resposta.");
    const here = renderToStaticMarkup(<MessageList entries={orphan} turn={startTurn("Oi", 0, 0)} opening={null} onRetry={() => {}} />);
    expect(here).not.toContain("Ficou sem resposta.");
  });

  it("não aparece quando a pergunta foi respondida", () => {
    const html = renderToStaticMarkup(<MessageList entries={entries} turn={null} opening={null} onRetry={() => {}} />);
    expect(html).not.toContain("Ficou sem resposta.");
  });

  it("queda do servidor do Tino não culpa o provedor", () => {
    const turn = { ...startTurn("Oi", 0, 0), running: false, error: { kind: "network" as const, message: "Failed to fetch", tino: true as const } };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={turn} opening={null} />);
    expect(html).toContain("a conexão com o Tino caiu");
    expect(html).not.toContain("provedor");
    expect(html).not.toContain("A sessão de hoje continua disponível.");
  });
});
