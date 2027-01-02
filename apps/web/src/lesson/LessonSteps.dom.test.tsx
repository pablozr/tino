// @vitest-environment happy-dom
// A aula em passos: o que aparece a cada resposta, para onde vai o foco e o que volta ao reabrir.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Assessment, LessonResponse } from "@tino/core";
import { askedIn } from "@tino/core/lesson/step-answers.schema.ts";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeSerious, installFakeCanvas } from "../a11y-check.ts";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { chatDraftKey, readDraft, resetDrafts } from "../tutor/draftStore.ts";
import { LessonScreen } from "./LessonScreen.tsx";
import { revisitSettled } from "./revisit.ts";

const ref = { courseId: "sd", lessonId: "05-leitura" };
const question = (name: string, right: number) => ({
  question: `Pergunta ${name}?`,
  options: [1, 2, 3].map((n) => ({ text: `${name} ${n}`, correct: n === right, ...(n === right ? {} : { repair: `Conserto ${name} ${n}` }) })),
  why: `Porquê ${name}`,
});
const response: LessonResponse = {
  courseId: "sd",
  courseTitle: "Sistemas distribuídos",
  fileName: "05-leitura.md",
  filePath: "C:/cofre-ficticio/estudos/sd/05-leitura.md",
  completedAt: null,
  exerciseResult: null,
  stepOrders: { um: { prediction: [3, 1, 2], check: [2, 3, 1], second: [3, 2, 1] }, dois: { check: [1, 2, 3], second: [1, 2, 3] } },
  lesson: {
    id: "05-leitura",
    title: "Leitura atrasada",
    summary: "resumo",
    objective: "Objetivo.",
    minutes: 15,
    explanation: "A abertura.",
    example: "O fechamento.",
    steps: [
      {
        id: "um",
        title: "Primeiro passo",
        prediction: { question: "O que acontece?", options: [{ text: "Palpite 1", correct: true }, { text: "Palpite 2", correct: false }, { text: "Palpite 3", correct: false }] },
        text: "Explicação do primeiro.\n\n### Detalhe\n\nMais.",
        check: question("A", 1),
        secondCase: question("B", 2),
      },
      { id: "dois", title: "Segundo passo", text: "Explicação do segundo.", check: question("C", 3), secondCase: question("D", 1) },
    ],
    exercise: { kind: "explicar", prompt: "Exercício final?" },
  },
};

let root: Root;
let host: HTMLElement;
let client: QueryClient;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  installFakeCanvas();
  localStorage.clear();
  document.documentElement.lang = "pt-BR";
  document.title = "Tino";
  open();
});
afterEach(() => {
  close();
  resetDrafts();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open(data: LessonResponse = response, language: "pt" | "en" = "pt") {
  client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData([...queryKeys.lesson, ref.courseId, ref.lessonId], data);
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
  act(() =>
    root.render(
      <LanguageContext value={language}>
        <QueryClientProvider client={client}>
          <LessonScreen {...ref} fromToday={false} />
        </QueryClientProvider>
      </LanguageContext>,
    ),
  );
}
function close() {
  act(() => root.unmount());
  host.remove();
}
function reopen(data?: LessonResponse, language?: "pt" | "en") {
  close();
  open(data, language);
}
const article = () => host.querySelector("article")!;
const text = () => article().textContent ?? "";
const button = (name: string) => [...article().querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(name) && !b.disabled);
const click = (name: string) => act(() => button(name)!.click());
const answer = (option: string) => {
  click(option);
  click("Conferir");
};
const aside = (label: string) => [...host.querySelectorAll<HTMLButtonElement>("aside[aria-label='Nesta aula'] button")].find((b) => b.textContent?.startsWith(label))!;
const describedBy = (element: Element | null) => document.getElementById(element?.getAttribute("aria-describedby") ?? "")?.textContent;
const labelledBy = (element: Element | null) => document.getElementById(element?.getAttribute("aria-labelledby") ?? "")?.textContent;

describe("aula em passos", () => {
  it("começa só com a abertura e o palpite, e o resto fica trancado no índice", () => {
    expect(text()).toContain("A abertura.");
    expect(text()).toContain("Parte 1 de 2");
    for (const hidden of ["Explicação do primeiro.", "Pergunta A?", "Segundo passo", "O fechamento.", "Exercício final?"]) {
      const body = [...article().querySelectorAll("section, aside")].map((e) => e.textContent).join();
      expect(body).not.toContain(hidden);
    }
    expect(aside("Primeiro passo").disabled).toBe(false);
    expect(aside("Segundo passo").disabled).toBe(true);
    expect(aside("Exemplo").disabled).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  it("o palpite abre a explicação sem dizer certo ou errado, e o foco vai para ela", () => {
    click("Palpite 2");
    expect(text()).toContain("Seu palpite");
    expect(text()).not.toMatch(/\bCert[ao]\b|Ainda não/);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Explicação");
    expect(document.activeElement?.textContent).toContain("Explicação do primeiro.");
    expect(article().querySelector("#parte-um h3#parte-um-resultado-pergunta")).not.toBeNull();
    expect(article().querySelectorAll("#parte-um h2")).toHaveLength(1);
  });

  it("dá para pular o palpite", () => {
    click("Prefiro ler direto");
    expect(text()).toContain("Pergunta A?");
    expect(text()).not.toContain("Seu palpite");
    expect(text()).not.toContain("Palpite 1");
  });

  it("acerto mostra o porquê, e Continuar abre o passo seguinte sem tirar o anterior", () => {
    click("Palpite 1");
    answer("A 1");
    expect(labelledBy(document.activeElement)).toBe("Certo");
    expect(describedBy(document.activeElement)).toBe("Porquê A");
    expect(text()).not.toContain("Pergunta B?");
    click("Continuar");
    expect(document.activeElement?.id).toBe("parte-dois");
    expect(text()).toContain("Explicação do primeiro.");
    expect(text()).toContain("Parte 2 de 2");
    expect(aside("Primeiro passo").textContent).toContain("concluída");
    expect(button("Continuar")).toBeUndefined();
  });

  it("erro mostra o conserto daquela opção e o segundo caso, sem entregar a certa", () => {
    click("Palpite 1");
    answer("A 3");
    expect(labelledBy(document.activeElement)).toBe("Ainda não");
    expect(describedBy(document.activeElement)).toBe("Conserto A 3");
    expect(text()).toContain("Pergunta B?");
    expect(text()).not.toContain("Porquê A");
    expect([...article().querySelectorAll("[role=radio]")].filter((option) => option.textContent?.includes("Certa"))).toHaveLength(0);
    expect(button("Continuar")).toBeUndefined();
    answer("B 2");
    expect(describedBy(document.activeElement)).toBe("Porquê B");
    expect(text()).not.toContain("Para rever");
    expect(button("Continuar")).toBeDefined();
  });

  it("segundo erro mostra o porquê, marca para rever, oferece a conversa e deixa seguir", () => {
    click("Prefiro ler direto");
    answer("A 2");
    answer("B 3");
    expect(describedBy(document.activeElement)).toBe("Conserto B 3Porquê B");
    expect(text()).toContain("Para rever");
    const talk = [...article().querySelectorAll("a")].find((a) => a.textContent === "Conversar sobre isto");
    const ask = [...host.querySelectorAll("aside a")].find((a) => a.textContent === "Perguntar sobre esta aula");
    expect(talk?.getAttribute("href")).toBe(ask?.getAttribute("href"));
    expect(aside("Primeiro passo").textContent).toContain("para rever");
    click("Continuar");
    expect(document.activeElement?.id).toBe("parte-dois");
  });

  it("a conversa do passo abre com o assunto escrito, sem enviar", () => {
    click("Prefiro ler direto");
    answer("A 2");
    answer("B 3");
    const talk = [...article().querySelectorAll("a")].find((a) => a.textContent === "Conversar sobre isto")!;
    // Sem trocar de tela: a troca puxaria o foco do teste seguinte.
    host.addEventListener("click", (event) => event.preventDefault());
    act(() => talk.click());
    expect(readDraft(chatDraftKey("sd"))).toBe("Não entendi a parte “Primeiro passo” desta aula: ");
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("/api/chat"))).toEqual([]);
  });

  it("antes do exercício, lista as partes que ficaram para rever, cada uma levando até ela", async () => {
    click("Prefiro ler direto");
    answer("A 2");
    answer("B 3");
    click("Continuar");
    answer("C 3");
    const line = () => [...article().querySelectorAll("p")].find((p) => /^(Antes do exercício, vale rever|Para rever):/.test(p.textContent ?? ""));
    expect(line()).toBeUndefined();
    click("Continuar");
    expect(line()?.textContent).toBe("Antes do exercício, vale rever:Primeiro passo");
    expect(line()!.compareDocumentPosition(article().querySelector("#exercicio")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const result = {
      assessment: {
        id: "sd/05-leitura#exercise@2026-12-16T10:00:00.000Z", item: { target: "exercise" as const, ...ref }, answer: { text: "resposta", confidence: "certeza" as const },
        answeredAt: "2026-12-16T10:00:00.000Z", elapsedMs: 1, status: "pendente" as const, score: null, option: null, criteria: [], gradedBy: null, gradedAt: null,
      },
      rubric: { criteria: ["c"], explanation: "e" },
    };
    act(() => void client.setQueryData([...queryKeys.lesson, ref.courseId, ref.lessonId], { ...response, exerciseResult: result }));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(line()?.textContent).toBe("Para rever:Primeiro passo");
    act(() => line()!.querySelector("button")!.click());
    expect(document.activeElement?.id).toBe("parte-um");
    expect(host.textContent).not.toContain("05-leitura.md");
  });

  it("parte que o aluno já mostrou ter entendido deixa de aparecer para rever", () => {
    const answers = { um: { prediction: "skipped" as const, check: 2, second: 3 }, dois: { check: 3 } };
    reopen({ ...response, stepAnswers: answers });
    expect(text()).toContain("vale rever");
    reopen({ ...response, stepAnswers: answers, settledSteps: ["um"] });
    expect(text()).toContain("Exercício final?");
    expect(text()).not.toContain("vale rever");
    expect(text()).not.toContain("Para rever");
    expect(aside("Primeiro passo").textContent).toContain("concluída");
  });

  it("depois do último passo vêm o exemplo e o exercício", () => {
    click("Palpite 1");
    answer("A 1");
    click("Continuar");
    answer("C 3");
    click("Continuar");
    expect(document.activeElement?.id).toBe("exemplo");
    expect(text()).toContain("Exercício final?");
    expect(aside("Exemplo").disabled).toBe(false);
  });

  it("ao voltar retoma de onde parou, sem puxar o foco", () => {
    click("Palpite 2");
    answer("A 3");
    reopen();
    expect(text()).toContain("Conserto A 3");
    expect(text()).toContain("Pergunta B?");
    expect(document.activeElement).toBe(document.body);
    answer("B 2");
    click("Continuar");
    reopen();
    expect(text()).toContain("Parte 2 de 2");
  });

  it("duas abas da mesma aula somam as respostas, sem uma apagar a outra", () => {
    const first = { root, host };
    open();
    const second = { root, host };
    const use = (tab: typeof first) => ({ root, host } = tab);
    use(first);
    click("Palpite 1");
    answer("A 1");
    click("Continuar");
    use(second);
    click("Palpite 2");
    expect(text()).toContain("Parte 2 de 2");
    expect(text()).toContain("Porquê A");
    answer("C 3");
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "tino.lesson.steps:sd/05-leitura" })));
    use(first);
    expect(text()).toContain("Porquê C");
    close();
    use(second);
    reopen();
    expect(text()).toContain("Porquê A");
    expect(text()).toContain("Porquê C");
  });

  it("quando o navegador para de guardar, o progresso da tela continua valendo", () => {
    click("Palpite 1");
    const stored = localStorage.getItem("tino.lesson.steps:sd/05-leitura");
    vi.stubGlobal("localStorage", {
      getItem: () => stored,
      setItem: () => {
        throw new Error("sem espaço");
      },
    });
    answer("A 1");
    click("Continuar");
    answer("C 3");
    expect(text()).toContain("Porquê A");
    expect(text()).toContain("Porquê C");
  });

  it("lance já respondido em outra aba leva o foco ao resultado", () => {
    click("Palpite 1");
    const first = { root, host };
    open();
    answer("A 1");
    close();
    ({ root, host } = first);
    answer("A 1");
    expect(labelledBy(document.activeElement)).toBe("Certo");
  });

  it("opção marcada e não conferida não passa para a pergunta que mudou", async () => {
    const completed = { ...response, completedAt: "2026-12-11T10:00:00.000Z" };
    reopen(completed);
    click("A 2");
    const [first, ...others] = response.lesson.steps!;
    const changed = { ...completed, lesson: { ...response.lesson, steps: [{ ...first!, check: question("Nova", 1) }, ...others] } };
    await act(async () => {
      client.setQueryData([...queryKeys.lesson, ref.courseId, ref.lessonId], changed);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(text()).toContain("Pergunta Nova?");
    expect(article().querySelectorAll("[role=radio][aria-checked=true]")).toHaveLength(0);
  });

  it("mostra as opções na ordem do servidor, e as setas seguem a ordem da tela", () => {
    const labels = (selector: string) => [...article().querySelectorAll(selector)].map((b) => b.textContent);
    expect(labels("#parte-um [role=group] button")).toEqual(["Palpite 3", "Palpite 1", "Palpite 2"]);
    click("Palpite 1");
    expect(labels("#parte-um [role=radio]")).toEqual(["A 2", "A 3", "A 1"]);
    const group = article().querySelector("[role=radiogroup]")!;
    for (let n = 0; n < 2; n++) act(() => void group.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
    expect(document.activeElement?.textContent).toBe("A 3");
    expect(document.activeElement?.getAttribute("aria-checked")).toBe("true");
    click("Conferir");
    expect(describedBy(document.activeElement)).toBe("Conserto A 3");
  });

  it("aula já concluída abre inteira, e ainda dá para responder", () => {
    reopen({ ...response, completedAt: "2026-12-11T10:00:00.000Z" });
    expect(text()).toContain("Parte 2 de 2");
    expect(text()).toContain("Exercício final?");
    answer("A 3");
    expect(text()).toContain("Conserto A 3");
    expect(button("Continuar")).toBeUndefined();
  });

  it("com progresso, oferece ir direto à parte parada, sem rolar sozinha", () => {
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
    expect(button("Ir para")).toBeUndefined();
    click("Palpite 1");
    answer("A 1");
    click("Continuar");
    scroll.mockClear();
    reopen();
    expect(document.activeElement).toBe(document.body);
    expect(scroll).not.toHaveBeenCalled();
    click("Ir para a parte 2");
    expect(document.activeElement?.id).toBe("parte-dois");
    answer("C 3");
    click("Continuar");
    reopen();
    click("Ir para o exercício");
    expect(document.activeElement?.id).toBe("exercicio");
    reopen({ ...response, completedAt: "2026-12-11T10:00:00.000Z" });
    expect(button("Ir para")).toBeUndefined();
  });

  it("só reabrir uma aula já concluída conta como releitura; concluir agora, não", async () => {
    const settled = () => revisitSettled(ref, "2026-12-11T10:00:00.000Z", { courseId: "sd", lessonId: "06-x" });
    const completed = { ...response, completedAt: "2026-12-11T10:00:00.000Z" };
    await act(async () => void client.setQueryData([...queryKeys.lesson, ref.courseId, ref.lessonId], completed));
    expect(settled()).toBe(false);
    reopen(completed);
    expect(settled()).toBe(true);
  });

  it("ao concluir, só sai da aula quando o passo novo já chegou a Agora", async () => {
    location.hash = "#/aula/sd/05-leitura";
    const graded: Assessment = { id: "sd/05#exercise@2026-12-11T10:00:00.000Z", item: { target: "exercise", ...ref }, answer: { text: "Resposta." }, answeredAt: "2026-12-11T10:00:00.000Z", elapsedMs: 1000, status: "corrigida", score: 90, option: null, criteria: [], gradedBy: { by: "core" }, gradedAt: "2026-12-11T10:00:05.000Z" };
    reopen({ ...response, exerciseResult: { assessment: graded, rubric: { criteria: [] } } });
    let arrive!: () => void;
    vi.stubGlobal("fetch", vi.fn((url: string) => url.endsWith("/api/today")
      ? new Promise((resolve) => { arrive = () => resolve(new Response("{}", { status: 500 })); })
      : Promise.resolve(new Response(null, { status: 204 }))));
    await act(async () => button("Concluir aula")!.click());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    expect(location.hash).toBe("#/aula/sd/05-leitura");
    await act(async () => arrive());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    expect(location.hash).toBe("#/hoje");
  });

  it("em inglês não sobra rótulo em português", () => {
    reopen(response, "en");
    expect(text()).toContain("Part 1 of 2");
    click("I'd rather just read");
    click("A 2");
    click("Check answer");
    click("B 1");
    click("Check answer");
    for (const label of ["Check your understanding", "The same idea in another case", "Not yet", "To revisit", "Talk about this", "Continue"]) expect(text()).toContain(label);
    expect(text()).not.toMatch(/Conferir|Parte|Ainda|Continuar/);
  });

  it("sem violação séria de acessibilidade no palpite, no erro e no fim", async () => {
    expect(await axeSerious("palpite", 10)).toEqual([]);
    click("Palpite 1");
    answer("A 2");
    expect(await axeSerious("erro com conserto", 10)).toEqual([]);
    answer("B 1");
    expect(await axeSerious("passo para rever", 10)).toEqual([]);
  });
});

describe("respostas no cofre", () => {
  type Sent = { stepId: string; asked: string; move: { kind: string; option?: number } };
  const [um] = response.lesson.steps!;
  let sent: Sent[];
  const settle = () => act(async () => { for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0)); });
  /** Um servidor que guarda a primeira resposta de cada pergunta, como o de verdade. */
  const server = (stored: Record<string, Record<string, unknown>> = {}) => {
    vi.mocked(fetch).mockImplementation(async (_url, init) => {
      if (init?.method !== "POST") return new Response("{}", { status: 500 });
      const body = JSON.parse(String(init.body)) as Sent;
      sent.push(body);
      const field = { predict: "prediction", skipPrediction: "prediction" }[body.move.kind] ?? body.move.kind;
      stored[body.stepId] = { [field]: body.move.option ?? "skipped", ...stored[body.stepId] };
      return Response.json(stored[body.stepId]);
    });
  };
  const moves = () => sent.map(({ stepId, move }) => [stepId, move.kind, move.option]);
  beforeEach(() => {
    sent = [];
  });

  it("cada clique vale na hora e segue para o servidor, com a pergunta que estava na tela", async () => {
    server();
    click("Palpite 1");
    answer("A 2");
    expect(text()).toContain("Pergunta B?");
    await settle();
    expect(moves()).toEqual([["um", "predict", 1], ["um", "check", 2]]);
    expect(sent[0]!.asked).toBe(askedIn(um!));
  });

  it("outro navegador, sem nada guardado, retoma do que o servidor sabe", () => {
    reopen({ ...response, stepAnswers: { um: { prediction: 1, check: 2, second: 1 } } });
    expect(text()).toContain("Segundo passo");
    expect(text()).toContain("Pergunta C?");
    expect(button("Continuar")).toBeUndefined();
    expect(text()).not.toContain("O fechamento.");
  });

  it("o que já estava só neste navegador é enviado uma vez, em ordem", async () => {
    click("Palpite 1");
    answer("A 2");
    answer("B 1");
    await settle();
    server();
    reopen();
    await settle();
    expect(moves()).toEqual([["um", "predict", 1], ["um", "check", 2], ["um", "second", 1]]);
    reopen({ ...response, stepAnswers: { um: { prediction: 1, check: 2, second: 1 } } });
    await settle();
    expect(sent).toHaveLength(3);
  });

  it("gravação que falha não trava nem perde a resposta: o próximo lance leva as duas", async () => {
    click("Palpite 1");
    await settle();
    expect(vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
    expect(text()).toContain("Explicação do primeiro.");
    server();
    answer("A 1");
    await settle();
    expect(moves()).toEqual([["um", "predict", 1], ["um", "check", 1]]);
  });

  it("em conflito, vale o servidor", async () => {
    click("Palpite 1");
    answer("A 1");
    await settle();
    server();
    reopen({ ...response, stepAnswers: { um: { prediction: 2, check: 2 } } });
    await settle();
    expect(text()).toContain("Conserto A 2");
    expect(text()).toContain("Pergunta B?");
    expect(sent).toEqual([]);
  });
});
