import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { Composer } from "./Composer.tsx";
import { choose, resetModelChoice } from "./modelChoice.ts";
import { ModelPicker, providerOptions } from "./ModelPicker.tsx";

const flagState = vi.hoisted(() => ({ enginePicker: false }));
vi.mock("../flags.ts", () => ({ flags: flagState }));

afterEach(() => {
  flagState.enginePicker = false;
  resetModelChoice();
});

type Engines = { id: string; name: string; status: string }[];

function wrap(node: React.ReactNode, engines?: Engines) {
  const client = new QueryClient();
  if (engines) client.setQueryData(queryKeys.engines, { engines });
  return renderToStaticMarkup(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

const composer = () => <Composer initialDraft="" running={false} onSend={() => {}} onStop={() => {}} />;
const codex = (status: string): Engines => [
  { id: "claude", name: "Claude", status: "available" },
  { id: "codex", name: "Codex", status },
];

describe("seletor na caixa de mensagem", () => {
  it("flag desligada: a caixa fica igual, sem seletor", () => {
    const html = wrap(composer());
    expect(html).not.toContain("aria-haspopup");
    expect(html).not.toContain("Provedor");
  });

  it("flag ligada: botão compacto com provedor, modelo e esforço atuais", () => {
    flagState.enginePicker = true;
    const html = wrap(composer());
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Provedor e modelo: Claude, Sonnet, esforço médio"');
    expect(html).toContain("Sonnet");
    expect(html).toContain("Médio");
    expect(html).not.toContain('role="dialog"');
    expect(html).toContain('role="status"');
  });

  it("aberto: três grupos de rádio, com a escolha atual marcada e a nota de simulação", () => {
    const html = wrap(<ModelPicker initialOpen />, codex("installed"));
    expect(html).toContain('aria-expanded="true"');
    expect(html).toMatch(/aria-controls="([^"]+)"[\s\S]*id="\1" role="dialog" aria-label="Provedor, modelo e esforço"/);
    for (const legend of ["Provedor", "Modelo", "Esforço"]) expect(html).toContain(`>${legend}</legend>`);
    expect(html).toMatch(/checked="" value="claude"/);
    expect(html).toMatch(/checked="" value="sonnet"/);
    expect(html).toMatch(/checked="" value="medium"/);
    expect(html).toMatch(/value="codex"\/>/);
    expect(html).toContain("ainda responde com o Claude");
  });

  it("Codex não instalado fica desativado, com o motivo em texto", () => {
    const html = wrap(<ModelPicker initialOpen />, codex("not_installed"));
    expect(html).toMatch(/disabled="" name="[^"]+" value="codex"/);
    expect(html).toContain("Não instalado");
  });

  it("a escolha vale para o próximo render e aparece no botão", () => {
    choose({ provider: "codex" });
    choose({ effort: "high" });
    const html = wrap(<ModelPicker />);
    expect(html).toContain('aria-label="Provedor e modelo: Codex, Padrão do Codex, esforço alto"');
  });

  it("marca oficial no botão e em cada provedor do menu, sem ser lida pelo leitor de tela", () => {
    const closed = wrap(<ModelPicker />);
    expect(closed).toMatch(/<button[^>]*>.*data-logo="claude"/);
    const open = wrap(<ModelPicker initialOpen />, codex("installed"));
    expect(open.match(/data-logo="claude"/g)).toHaveLength(2);
    expect(open).toContain('data-logo="codex"');
    expect(open).not.toMatch(/<svg(?![^>]*aria-hidden="true")[^>]*data-logo/);
  });

  it("uma marca de seleção em cada grupo, só no item escolhido", () => {
    const html = wrap(<ModelPicker initialOpen />, codex("installed"));
    const labels = html.split("<label").slice(1).map((chunk) => chunk.slice(0, chunk.indexOf("</label>")));
    expect(labels).toHaveLength(8); // 2 provedores + 3 modelos do Claude + 3 esforços
    // O ícone de check é o único traço (stroke) dentro dos itens; as marcas dos provedores são preenchidas.
    for (const label of labels) expect(/stroke="currentColor"/.test(label)).toBe(/checked=""/.test(label));
    expect(labels.filter((label) => /checked=""/.test(label))).toHaveLength(3);
  });

  it("sem resposta do servidor, só o Claude aparece", () => {
    expect(providerOptions(undefined).map((item) => item.id)).toEqual(["claude"]);
    expect(providerOptions(codex("installed")).map((item) => item.disabled)).toEqual([false, false]);
  });
});

describe("choose", () => {
  it("trocar de provedor leva ao primeiro modelo dele e mantém o esforço", () => {
    choose({ effort: "low" });
    choose({ provider: "codex" });
    const html = wrap(<ModelPicker />, codex("installed"));
    expect(html).toContain("Codex, Padrão do Codex, esforço baixo");
  });

  it("ignora um modelo que não é do provedor atual", () => {
    choose({ model: "codex-default" });
    expect(wrap(<ModelPicker />)).toContain("Claude, Sonnet, esforço médio");
  });
});
