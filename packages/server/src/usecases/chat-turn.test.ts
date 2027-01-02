import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { conversationResponseSchema, type ChatStreamEvent, type ConversationEntry, type TutorContext, type TutorEvent, type TutorPort } from "@tino/core";
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { directionFileSample } from "../../../core/src/direction/direction.test-data.ts";
import { conversationRoutes } from "../routes/conversation.routes.ts";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { runChatTurn } from "./chat-turn.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);
const action = { verb: "created", target: "lesson", label: "Aula 03" } as const;

describe("runChatTurn", () => {
  it("repassa os eventos, grava a resposta e só então manda done", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({
      chat: [{ type: "status", text: "pensando" },
        { type: "text_delta", text: "Olá, " },
        { type: "text_delta", text: "mundo." },
        { type: "text", text: "Olá, mundo." },
        { type: "action", action },
      ],
    });
    const order: string[] = [];
    const sent: ChatStreamEvent[] = [];
    const spy = {
      ...vault,
      appendConversation: async (date: string, entry: ConversationEntry) => {
        order.push(`append:${entry.role}`);
        await vault.appendConversation(date, entry);
      },
    };
    await runChatTurn({
      vault: spy,
      tutor,
      req: { message: "oi" },
      signal: new AbortController().signal,
      send: (ev) => {
        order.push(ev.type);
        sent.push(ev);
      },
      now,
    });

    expect(order).toEqual(["append:user", "status", "text_delta", "text_delta", "text", "action", "append:assistant", "done"]);
    const entries = await vault.readConversation("2026-11-30");
    expect(entries[1]).toMatchObject({ text: "Olá, mundo.", actions: [action] });
    expect(sent.at(-1)).toEqual({ type: "done", entry: entries[1] });
  });

  it("quando só a gravação da resposta falha, entrega o texto com o aviso de que não foi salvo", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({ chat: [{ type: "text", text: "Resposta inteira." }] });
    const failing = {
      ...vault,
      appendConversation: (date: string, entry: ConversationEntry) =>
        entry.role === "assistant" ? Promise.reject(new Error("disco cheio")) : vault.appendConversation(date, entry),
    };
    const sent: ChatStreamEvent[] = [];
    const log = vi.fn();
    await runChatTurn({ vault: failing, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: (ev) => sent.push(ev), now, log });
    expect(sent.at(-1)).toMatchObject({ type: "done", unsaved: true, entry: { text: "Resposta inteira." } });
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("disco cheio"));
    expect((await vault.readConversation("2026-11-30")).map((entry) => entry.role)).toEqual(["user"]);
  });

  it("junta blocos de texto com linha em branco", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({ chat: [{ type: "text", text: "Primeiro." }, { type: "text", text: "Segundo." }] });
    await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: () => {}, now });
    const entries = await vault.readConversation("2026-11-30");
    expect(entries[1]?.text).toBe("Primeiro.\n\nSegundo.");
    expect(entries[1]).not.toHaveProperty("activity");
  });

  it("persiste a atividade do turno e descarta passo sem fim", async () => {
    const { vault } = await vaults.make();
    const times = [0, 0, 0, 2, 3, 5].map((s) => new Date(2026, 10, 30, 12, 0, s));
    const clock = () => times.shift() ?? new Date(2026, 10, 30, 12, 0, 5);
    const tutor = createScriptedTutor({
      chat: [
        { type: "thinking", text: "hum" },
        { type: "step_start", id: "a", kind: "read", label: "Leu a aula", detail: "cursos/x/y.md" },
        { type: "step_end", id: "a", ok: true, ms: 800 },
        { type: "step_start", id: "b", kind: "web", label: "Pesquisou na web" },
        { type: "text", text: "ok" },
      ],
    });
    await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: () => {}, now: clock });
    const entries = await vault.readConversation("2026-11-30");
    expect(entries[1]?.activity).toEqual({ ms: 5000, steps: [{ kind: "read", label: "Leu a aula", detail: "cursos/x/y.md", ok: true, ms: 800 }] });
  });

  it("no estudo, lê e grava no arquivo do curso e leva o curso ao contexto", async () => {
    const { vault } = await vaults.make();
    await vault.appendCourseConversation("exemplo", { at: "2026-11-29T10:00:00.000Z", role: "user", text: "antes" });
    let seen: TutorContext | null = null;
    const tutor: TutorPort = {
      ...createScriptedTutor({}),
      async *chat(input) {
        seen = input.context;
        yield { type: "text", text: "ok" };
      },
    };
    await runChatTurn({ vault, tutor, req: { message: "oi", context: { courseId: "exemplo" } }, signal: new AbortController().signal, send: () => {}, now });
    expect(seen).toMatchObject({
      study: {
        courseId: "exemplo",
        lessons: [
          { id: "01-primeira", done: true },
          { id: "02-segunda", done: false },
        ],
        planned: [{ id: "03-terceira" }],
      },
      recent: [{ text: "antes" }],
    });
    expect((await vault.readCourseConversation("exemplo")).map((e) => e.text)).toEqual(["antes", "oi", "ok"]);
    expect(await vault.readConversation("2026-11-30")).toEqual([]);
  });

  it("na virada do dia leva o fim da conversa geral anterior, e no estudo não", async () => {
    const { vault } = await vaults.make();
    await vault.appendConversation("2026-11-29", { at: "2026-11-29T23:59:00.000Z", role: "assistant", text: "Amanhã diga bora." });
    const seen: TutorContext[] = [];
    const tutor: TutorPort = {
      ...createScriptedTutor({}),
      async *chat(input) {
        seen.push(input.context);
        yield { type: "text", text: "ok" };
      },
    };
    const turn = (req: Parameters<typeof runChatTurn>[0]["req"]) => runChatTurn({ vault, tutor, req, signal: new AbortController().signal, send: () => {}, now: () => new Date(2026, 10, 30, 0, 1, 0) });
    await turn({ message: "bora" });
    await turn({ message: "bora", context: { courseId: "exemplo" } });
    expect(seen[0]).toMatchObject({ recent: [], previousDay: { date: "2026-11-29", entries: [{ role: "assistant", text: "Amanhã diga bora." }] } });
    expect(seen[1]).not.toHaveProperty("previousDay");
    expect(await vault.readConversation("2026-11-29")).toHaveLength(1);
  });

  it("monta o contexto com entrevista sem perfil e com a aula pedida", async () => {
    const { vault, root } = await vaults.make();
    await rm(join(root, "perfil.md"));
    let seen: TutorContext | null = null;
    const tutor: TutorPort = {
      ...createScriptedTutor({}),
      async *chat(input) {
        seen = input.context;
      },
    };
    await runChatTurn({
      vault,
      tutor,
      req: { message: "explica", context: { lessonRef: { courseId: "exemplo", lessonId: "02-segunda" } } },
      signal: new AbortController().signal,
      send: () => {},
      now,
    });
    expect(seen).toMatchObject({ mode: "interview", lesson: { title: "Segunda" }, recent: [] });
  });

  it("sem perfil, parte da direção escolhida e do curso em foco; no estudo, não leva nenhum dos dois", async () => {
    const { vault, root } = await vaults.make();
    await rm(join(root, "perfil.md"));
    const { name } = await vault.addDirection(directionFileSample());
    await vault.chooseDirection(name, { directionId: "dados", at: now().toISOString(), courseId: "dados-1" });
    const seen: TutorContext[] = [];
    const tutor: TutorPort = {
      ...createScriptedTutor({}),
      async *chat(input) {
        seen.push(input.context);
        yield { type: "text", text: "ok" };
      },
    };
    const turn = (req: Parameters<typeof runChatTurn>[0]["req"]) => runChatTurn({ vault, tutor, req, signal: new AbortController().signal, send: () => {}, now });
    await turn({ message: "oi" });
    await turn({ message: "oi", context: { courseId: "exemplo" } });
    expect(seen[0]).toMatchObject({
      mode: "normal",
      direction: { title: "Direção dados", goal: "Conduzir decisões de arquitetura.", trial: { endsOn: "2026-12-09", state: "running" } },
      current: { courseId: "exemplo", done: 1, total: 3 },
    });
    expect(seen[1]).not.toHaveProperty("direction");
    expect(seen[1]).not.toHaveProperty("current");
  });

  it("perfil que existe e não abre não vira entrevista", async () => {
    const { vault, root } = await vaults.make();
    await writeFile(join(root, "perfil.md"), "---\nupdatedAt: [\n---\nmeu perfil", "utf8");
    let seen: TutorContext | null = null;
    const tutor: TutorPort = {
      ...createScriptedTutor({}),
      async *chat(input) {
        seen = input.context;
      },
    };
    await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: () => {}, now });
    expect(seen).toMatchObject({ mode: "normal" });
  });

  it("leva o guardado em foco e os abertos ao contexto", async () => {
    const { vault } = await vaults.make();
    const draft = { kind: "note" as const, url: null, title: "Monads", savedAt: now().toISOString(), courseId: null, status: "open" as const, resolvedAt: null, ref: null };
    const focus = await vault.addSaved(draft);
    const other = await vault.addSaved({ ...draft, title: "Lenses" });
    let seen: TutorContext | null = null;
    const tutor: TutorPort = {
      ...createScriptedTutor({}),
      async *chat(input) {
        seen = input.context;
      },
    };
    await runChatTurn({ vault, tutor, req: { message: "oi", context: { savedId: focus.id } }, signal: new AbortController().signal, send: () => {}, now });
    expect(seen).toMatchObject({ savedFocus: { id: focus.id }, savedOpen: [{ id: other.id }] });
  });

  it("registra o erro do orientador e o rascunho na entrada e no stream", async () => {
    const { vault } = await vaults.make();
    const error: TutorEvent = { type: "error", kind: "limit", message: "limite" };
    const sent: ChatStreamEvent[] = [];
    const tutor = createScriptedTutor({ chat: [
      { type: "text", text: "Primeira parte." },
      { type: "text_delta", text: "Segunda" },
      { type: "text_delta", text: " parte por terminar" },
      error,
    ] });
    await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: (e) => sent.push(e), now });
    const entries = await vault.readConversation("2026-11-30");
    expect(entries[1]).toMatchObject({ text: "Primeira parte.\n\nSegunda parte por terminar", error: { kind: "limit", message: "limite" } });
    expect(sent.at(-1)).toEqual({ type: "done", entry: entries[1] });
  });

  it.each([undefined, "exemplo"])("grava o parcial interrompido e descarta a resposta tardia (curso %s)", async (courseId) => {
    const { vault } = await vaults.make();
    const abort = new AbortController();
    const tutor = createScriptedTutor({ chat: [
      { type: "text", text: "Primeiro bloco." },
      { type: "text_delta", text: "Parcial" },
      { type: "text", text: "Resposta completa tardia" },
    ] });
    const sent: ChatStreamEvent[] = [];
    await runChatTurn({
      vault, tutor, req: { message: "oi", ...(courseId ? { context: { courseId } } : {}) }, signal: abort.signal, now,
      send(ev) {
        sent.push(ev);
        if (ev.type === "text_delta") abort.abort();
      },
    });
    expect(sent.map((ev) => ev.type)).toEqual(["text", "text_delta"]);
    const entries = courseId ? await vault.readCourseConversation(courseId) : await vault.readConversation("2026-11-30");
    expect(entries).toMatchObject([
      { role: "user", text: "oi" },
      { role: "assistant", text: "Primeiro bloco.\n\nParcial", error: { kind: "unknown", message: "Resposta interrompida." } },
    ]);
  });

  it("não grava uma resposta vazia quando a conexão fecha antes do texto", async () => {
    const { vault } = await vaults.make();
    const abort = new AbortController();
    const tutor = createScriptedTutor({ chat: [{ type: "status", text: "Pensando" }] });
    await runChatTurn({
      vault, tutor, req: { message: "oi" }, signal: abort.signal, now,
      send: () => abort.abort(),
    });
    expect(await vault.readConversation("2026-11-30")).toMatchObject([{ role: "user", text: "oi" }]);
  });

  it("grava o que o orientador fez quando a conexão fecha antes do texto", async () => {
    const { vault } = await vaults.make();
    const abort = new AbortController();
    const tutor = createScriptedTutor({ chat: [{ type: "action", action }] });
    await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: abort.signal, now, send: () => abort.abort() });
    expect(await vault.readConversation("2026-11-30")).toMatchObject([
      { role: "user", text: "oi" },
      { role: "assistant", text: "", actions: [action], error: { kind: "unknown", message: "Resposta interrompida." } },
    ]);
  });

  it("grava a ação que já aconteceu quando ela chega logo depois da conexão fechar", async () => {
    const { vault } = await vaults.make();
    const abort = new AbortController();
    const tutor = createScriptedTutor({ chat: [{ type: "text_delta", text: "Criando" }, { type: "action", action }] });
    const sent: ChatStreamEvent[] = [];
    await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: abort.signal, now, send: (ev) => { sent.push(ev); abort.abort(); } });
    expect(sent.map((ev) => ev.type)).toEqual(["text_delta"]);
    expect((await vault.readConversation("2026-11-30"))[1]).toMatchObject({ text: "Criando", actions: [action] });
  });

  it("grava todas as ações do turno, mesmo com outros eventos entre a conexão fechar e elas", async () => {
    const { vault } = await vaults.make();
    const abort = new AbortController();
    const tutor = createScriptedTutor({ chat: [
      { type: "text_delta", text: "Criando" }, { type: "text_delta", text: " mais" },
      { type: "action", action }, { type: "action", action },
    ] });
    const sent: ChatStreamEvent[] = [];
    await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: abort.signal, now, send: (ev) => { sent.push(ev); abort.abort(); } });
    expect(sent).toHaveLength(1);
    expect((await vault.readConversation("2026-11-30"))[1]).toMatchObject({ text: "Criando", actions: [action, action] });
  });

  it("converte exceção do orientador em erro e ainda fecha o turno", async () => {
    const { vault } = await vaults.make();
    const tutor: TutorPort = {
      ...createScriptedTutor({}),
      async *chat() {
        throw new Error("quebrou");
      },
    };
    const sent: ChatStreamEvent[] = [];
    await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: (e) => sent.push(e), now });
    expect(sent.map((e) => e.type)).toEqual(["error", "done"]);
    expect(JSON.stringify(sent)).not.toContain("quebrou");
  });
});

describe("pergunta sem resposta", () => {
  it("tentar de novo não grava a pergunta outra vez nem a repete no contexto", async () => {
    const { vault } = await vaults.make();
    await vault.appendConversation("2026-11-30", { at: "2026-11-30T11:00:00.000Z", role: "user", text: "oi" });
    let seen: TutorContext | null = null;
    const tutor: TutorPort = {
      ...createScriptedTutor({}),
      async *chat(input) {
        seen = input.context;
        yield { type: "text", text: "ok" };
      },
    };
    await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: () => {}, now });
    expect((await vault.readConversation("2026-11-30")).map((e) => e.text)).toEqual(["oi", "ok"]);
    expect(seen).toMatchObject({ recent: [] });
  });
});
