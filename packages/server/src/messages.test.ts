import { agentMessages } from "@tino/agent";
import type { ChatStreamEvent, TutorPort } from "@tino/core";
import { describe, expect, it } from "vitest";
import { createApp } from "./http/create-app.ts";
import { localizeNotice, serverMessages, serverMessagesFor } from "./messages.ts";
import { createRunningWork } from "./queue/running-work.ts";
import { createSerialQueue } from "./queue/serial-queue.ts";
import { conversationRoutes } from "./routes/conversation.routes.ts";
import { createFakeIndex } from "./testing/fake-index.ts";
import { createScriptedTutor } from "./testing/fake-tutor-port.ts";
import { createTempVaults } from "./testing/temp-vault.ts";
import { send, startTestServer } from "./testing/test-server.ts";
import { runChatTurn } from "./usecases/chat-turn.ts";
import { createEnsureToday } from "./usecases/ensure-today.ts";
import { buildTodayView } from "./usecases/today-view.ts";

const english = { current: async () => "en" as const };
const portuguese = { current: async () => "pt" as const };

describe("mensagens do servidor nos dois idiomas", () => {
  it("escolhe o dicionário pelo current() da preferência de idioma", async () => {
    expect(await serverMessagesFor()).toBe(serverMessages.pt);
    expect(await serverMessagesFor(portuguese)).toBe(serverMessages.pt);
    expect(await serverMessagesFor(english)).toBe(serverMessages.en);
    expect(serverMessages.en.notices.limit).toBe("The tutor did not respond (plan limit). Session put together by the app.");
    expect(serverMessages.en.courseNotFound("exemplo")).toBe("Course not found: exemplo");
    expect(localizeNotice(serverMessages.pt.notices.limit, "en")).toBe(serverMessages.en.notices.limit);
    expect(localizeNotice(serverMessages.pt.notices.limit, "pt")).toBe(serverMessages.pt.notices.limit);
    expect(localizeNotice(null, "en")).toBeNull();
  });

  it("responde erros HTTP em inglês quando o idioma atual é en", async () => {
    const running = await startTestServer((port) => createApp({ port, devOrigins: false, routers: [], webDist: null, log: () => {}, language: english }));
    try {
      const notFound = await send(running.port, { path: "/api/nada" });
      expect(notFound.status).toBe(404);
      expect(notFound.json).toEqual({ error: { code: "not_found", message: "Route not found: GET /api/nada" } });
      const host = await send(running.port, { path: "/api/nada", headers: { host: "evil.example" } });
      expect(host.status).toBe(403);
      expect(host.json).toEqual({ error: { code: "forbidden", message: "Host not allowed." } });
      const media = await send(running.port, { method: "POST", path: "/api/nada", body: "a" });
      expect(media.status).toBe(415);
      expect(media.json).toEqual({ error: { code: "unsupported_media_type", message: "Send application/json." } });
      const json = await send(running.port, { method: "POST", path: "/api/nada", headers: { "content-type": "application/json" }, body: "{" });
      expect(json.status).toBe(400);
      expect(json.json).toEqual({ error: { code: "invalid_input", message: "Invalid JSON." } });
    } finally {
      await running.close();
    }
  });

  it("grava a sessão em português canônico e localiza só a resposta da API em inglês", async () => {
    const vaults = createTempVaults();
    try {
      const now = () => new Date(2026, 10, 30, 12, 0, 0);
      const { vault } = await vaults.make();
      await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
      // Aviso que uma versão anterior deixou na sessão de hoje.
      await vault.writeToday({ ...(await vault.readToday())!, notice: serverMessages.pt.notices.limit });
      const stored = await vault.readToday();
      expect(stored?.rationale).toBe("Sessão montada pelo app: revisão do dia e a próxima aula de Curso de exemplo.");
      expect(stored?.items.find((item) => item.kind === "review")?.title).toBe("Revisão: Primeira");
      expect(stored?.items.find((item) => item.kind === "lesson")?.subtitle).toBe("Aula 02 · resumo de Segunda");
      const view = await buildTodayView({ vault, index: createFakeIndex(), now, language: english });
      expect(view.session?.rationale).toBe("Session put together by the app: today's review and the next lesson from Curso de exemplo.");
      expect(view.session?.notice).toBe(serverMessages.en.notices.limit);
      expect(view.session?.items.find((item) => item.kind === "review")?.title).toBe("Review: Primeira");
      expect(view.session?.items.find((item) => item.kind === "lesson")?.subtitle).toBe("Lesson 02 · resumo de Segunda");
      expect((await vault.readToday())?.notice).toBe(serverMessages.pt.notices.limit);
    } finally {
      await vaults.cleanup();
    }
  });

  it("persiste passos e erros da IA em português canônico e localiza SSE, done e GET da conversa", async () => {
    const vaults = createTempVaults();
    try {
      const now = () => new Date(2026, 10, 30, 12, 0, 0);
      const { vault } = await vaults.make();
      const tutor = createScriptedTutor({
        chat: [
          { type: "step_start", id: "a", kind: "read", label: "Leu a aula", detail: "cursos/exemplo/01-primeira.md" },
          { type: "step_end", id: "a", ok: true, ms: 100 },
          { type: "error", kind: "network", message: agentMessages.pt.errors.network },
        ],
      });
      const sent: ChatStreamEvent[] = [];
      await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: (event) => sent.push(event), now, language: english });
      const stored = await vault.readConversation("2026-11-30");
      expect(stored[1]).toMatchObject({
        activity: { steps: [{ label: "Leu a aula", ok: true, ms: 100 }] },
        error: { kind: "network", message: agentMessages.pt.errors.network },
      });
      const step = sent.find((event) => event.type === "step_start");
      expect(step).toMatchObject({ label: "Read the lesson" });
      expect(sent.find((event) => event.type === "error")).toMatchObject({ message: agentMessages.en.errors.network });
      const done = sent.find((event) => event.type === "done");
      expect(done).toMatchObject({
        entry: { activity: { steps: [{ label: "Read the lesson" }] }, error: { kind: "network", message: agentMessages.en.errors.network } },
      });

      const running = await startTestServer((port) => createApp({ port, devOrigins: false, routers: [conversationRoutes({ vault, turns: createRunningWork(), now, language: english })], webDist: null, log: () => {} }));
      try {
        const response = await send(running.port, { path: "/api/conversation" });
        expect(response.status).toBe(200);
        const body = response.json as { entries: unknown[] };
        expect(body.entries[1]).toMatchObject({
          activity: { steps: [{ label: "Read the lesson", ok: true, ms: 100 }] },
          error: { kind: "network", message: agentMessages.en.errors.network },
        });
      } finally {
        await running.close();
      }
    } finally {
      await vaults.cleanup();
    }
  });

  it("guarda exceção do orientador em português e envia error e done localizados em inglês", async () => {
    const vaults = createTempVaults();
    try {
      const now = () => new Date(2026, 10, 30, 12, 0, 0);
      const { vault } = await vaults.make();
      const tutor: TutorPort = {
        ...createScriptedTutor({}),
        async *chat() {
          throw new Error("quebrou");
        },
      };
      const sent: ChatStreamEvent[] = [];
      await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: (event) => sent.push(event), now, language: english });
      const stored = await vault.readConversation("2026-11-30");
      expect(stored[1]?.error).toEqual({ kind: "unknown", message: serverMessages.pt.tutorFailedMidResponse });
      expect(sent.find((event) => event.type === "error")).toMatchObject({ message: serverMessages.en.tutorFailedMidResponse });
      expect(sent.find((event) => event.type === "done")).toMatchObject({ entry: { error: { kind: "unknown", message: serverMessages.en.tutorFailedMidResponse } } });
    } finally {
      await vaults.cleanup();
    }
  });

  it("persiste os detalhes de ação em português canônico e localiza SSE, done e GET da conversa", async () => {
    const vaults = createTempVaults();
    try {
      const now = () => new Date(2026, 10, 30, 12, 0, 0);
      const { vault } = await vaults.make();
      const actions = [
        { verb: "saved", target: "saved", label: "Filas", detail: "sem assunto" },
        { verb: "resolved", target: "saved", label: "Filas", detail: "virou aula", link: { screen: "lesson", courseId: "exemplo", lessonId: "01-primeira" } },
        { verb: "resolved", target: "saved", label: "Cursos", detail: "virou curso" },
        { verb: "changed", target: "plan", label: "Plano de estudo" },
        { verb: "changed", target: "profile", label: "Perfil" },
        { verb: "created", target: "lesson", label: "Perfil" },
        { verb: "created", target: "course", label: "Plano de estudo" },
        { verb: "changed", target: "saved", label: "Plano de estudo" },
      ] as const;
      const tutor = createScriptedTutor({ chat: [...actions.map((action) => ({ type: "action" as const, action: structuredClone(action) })), { type: "text", text: "ok" }] });
      const sent: ChatStreamEvent[] = [];
      await runChatTurn({ vault, tutor, req: { message: "oi" }, signal: new AbortController().signal, send: (event) => sent.push(event), now, language: english });
      const stored = await vault.readConversation("2026-11-30");
      expect(stored[1]?.actions).toEqual(actions.map((action) => structuredClone(action)));
      const expectedEnglish = [
        { label: "Filas", detail: "no subject" },
        { label: "Filas", detail: "became a lesson" },
        { label: "Cursos", detail: "became a course" },
        { label: "Study plan" },
        { label: "Profile" },
        { label: "Perfil" },
        { label: "Plano de estudo" },
        { label: "Plano de estudo" },
      ];
      const sentActions = sent.filter((event) => event.type === "action").map((event) => event.action);
      expect(sentActions).toMatchObject(expectedEnglish);
      const done = sent.find((event) => event.type === "done");
      expect(done).toMatchObject({ entry: { actions: expectedEnglish } });
      const outbound = JSON.stringify({ sentActions, done });
      for (const portuguese of ["sem assunto", "virou aula", "virou curso"]) expect(outbound).not.toContain(portuguese);
      expect(sentActions[5]).toMatchObject({ target: "lesson", label: "Perfil" });
      expect(sentActions[6]).toMatchObject({ target: "course", label: "Plano de estudo" });
      expect(sentActions[7]).toMatchObject({ target: "saved", label: "Plano de estudo" });

      const running = await startTestServer((port) => createApp({ port, devOrigins: false, routers: [conversationRoutes({ vault, turns: createRunningWork(), now, language: english })], webDist: null, log: () => {} }));
      try {
        const response = await send(running.port, { path: "/api/conversation" });
        expect(response.status).toBe(200);
        const body = response.json as { entries: Array<{ actions?: unknown }> };
        expect(body.entries[1]?.actions).toMatchObject(expectedEnglish);
        expect(JSON.stringify(body)).not.toContain("sem assunto");
      } finally {
        await running.close();
      }
    } finally {
      await vaults.cleanup();
    }
  });
});
