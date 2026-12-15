import { describe, expect, it } from "vitest";
import { createApp } from "./http/create-app.ts";
import { serverMessages, serverMessagesFor } from "./messages.ts";
import { createSerialQueue } from "./queue/serial-queue.ts";
import { createScriptedTutor } from "./testing/fake-tutor-port.ts";
import { createTempVaults } from "./testing/temp-vault.ts";
import { send, startTestServer } from "./testing/test-server.ts";
import { createEnsureToday } from "./usecases/ensure-today.ts";

const english = { current: async () => "en" as const };
const portuguese = { current: async () => "pt" as const };

describe("mensagens do servidor nos dois idiomas", () => {
  it("escolhe o dicionário pelo current() da preferência de idioma", async () => {
    expect(await serverMessagesFor()).toBe(serverMessages.pt);
    expect(await serverMessagesFor(portuguese)).toBe(serverMessages.pt);
    expect(await serverMessagesFor(english)).toBe(serverMessages.en);
    expect(serverMessages.en.notices.limit).toBe("The tutor did not respond (plan limit). Session put together by the app.");
    expect(serverMessages.en.courseNotFound("exemplo")).toBe("Course not found: exemplo");
    expect(serverMessages.en.reviewTitle("Segunda")).toBe("Review: Segunda");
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

  it("grava aviso, título da revisão, subtítulo e racional em inglês na sessão do dia", async () => {
    const vaults = createTempVaults();
    try {
      const now = () => new Date(2026, 10, 30, 12, 0, 0);
      const { vault } = await vaults.make();
      await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue(), language: english }).ensure();
      const fallback = await vault.readToday();
      expect(fallback?.rationale).toBe("Session put together by the app: today's review and the next lesson from Curso de exemplo.");
      expect(fallback?.notice).toBe("The tutor did not respond (plan limit). Session put together by the app.");
      expect(fallback?.items.find((item) => item.kind === "review")?.title).toBe("Review: Primeira");
      expect(fallback?.items.find((item) => item.kind === "lesson")?.subtitle).toBe("Lesson 02 · resumo de Segunda");
    } finally {
      await vaults.cleanup();
    }
  });
});
