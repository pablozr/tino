import { conversationResponseSchema } from "@tino/core";
import express from "express";
import { afterEach, expect, it, vi } from "vitest";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { chatRoutes } from "./chat.routes.ts";
import { conversationRoutes } from "./conversation.routes.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

it("reabre a conversa com o parcial depois de interromper o stream HTTP", async () => {
  const { vault } = await vaults.make();
  const now = () => new Date(2026, 10, 30, 12);
  const tutor = createScriptedTutor({});
  vi.spyOn(tutor, "chat").mockImplementation(async function* ({ signal }) {
    yield { type: "text_delta", text: "Começo da resposta" };
    if (!signal.aborted) await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
  });
  const log = vi.fn();
  const { port, close } = await startTestServer(() =>
    express().use(express.json(), chatRoutes({ vault, tutor, now, log }), conversationRoutes({ vault, now })),
  );
  const abort = new AbortController();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "oi" }), signal: abort.signal,
    });
    const chunk = await response.body?.getReader().read();
    expect(new TextDecoder().decode(chunk?.value)).toContain("Começo da resposta");
    abort.abort();
    await vi.waitFor(async () => {
      const reopened = conversationResponseSchema.parse((await send(port, { path: "/api/conversation" })).json);
      expect(reopened.entries).toMatchObject([
        { role: "user", text: "oi" },
        { role: "assistant", text: "Começo da resposta", error: { kind: "unknown", message: "Resposta interrompida." } },
      ]);
    });
    expect(log).not.toHaveBeenCalled();
  } finally {
    abort.abort();
    await close();
  }
});
