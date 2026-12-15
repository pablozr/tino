import { describe, expect, it } from "vitest";
import { createApp } from "./http/create-app.ts";
import { localizeNotice, serverMessages, serverMessagesFor } from "./messages.ts";
import { createSerialQueue } from "./queue/serial-queue.ts";
import { createFakeIndex } from "./testing/fake-index.ts";
import { createScriptedTutor } from "./testing/fake-tutor-port.ts";
import { createTempVaults } from "./testing/temp-vault.ts";
import { send, startTestServer } from "./testing/test-server.ts";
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
      await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();
      const stored = await vault.readToday();
      expect(stored?.rationale).toBe("Sessão montada pelo app: revisão do dia e a próxima aula de Curso de exemplo.");
      expect(stored?.notice).toBe(serverMessages.pt.notices.limit);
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
});
