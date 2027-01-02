import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { todayResponseSchema } from "@tino/core";
import express from "express";
import { afterEach, expect, it, vi } from "vitest";
import { compose } from "../compose.ts";
import { loadConfig } from "../config/load-config.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";

const { queryFn } = vi.hoisted(() => ({ queryFn: vi.fn(() => { throw new Error("a IA foi chamada"); }) }));
vi.mock("../../../agent/src/runtime/claude/query-fn.ts", () => ({ defaultQueryFn: queryFn }));

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

it("abrir o app com o orientador real monta o dia sem chamar a IA, mesmo com correção pendente", async () => {
  const [{ vault, root }, preferenceDir] = await Promise.all([vaults.make(), vaults.makePreferenceDir()]);
  expect(await vault.readProfile()).not.toBeNull();
  await vault.saveAssessment({
    id: "exemplo/01-primeira#exercise@pendente",
    item: { target: "exercise", courseId: "exemplo", lessonId: "01-primeira" },
    answer: { text: "resposta" },
    answeredAt: "2026-11-29T10:00:00.000Z",
    elapsedMs: null,
    status: "pendente",
    score: null,
    option: null,
    criteria: [],
    gradedBy: null,
    gradedAt: null,
  });
  const { port, close } = await startTestServer(() => express());
  await close();
  const config = loadConfig([
    "--port", String(port), "--data-dir", root, "--log-dir", join(preferenceDir, "logs"),
    "--index-file", join(preferenceDir, "index.sqlite"), "--engine-preference-dir", preferenceDir, "--rebuild-index",
  ], {});
  if (!config.ok) throw new Error(config.error.message);
  expect(config.value.tutor).toBe("claude");

  const app = compose(config.value, () => {});
  try {
    await app.start();
    expect((await send(port, { path: "/api/today/ensure", method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status).toBe(204);
    const today = todayResponseSchema.parse((await send(port, { path: "/api/today" })).json);
    expect(today.session).toMatchObject({ source: "fallback", notice: null });
    expect(today.session?.items.map((item) => item.kind)).toEqual(["review", "lesson"]);
    // O que a abertura deixa em segundo plano também não pode chamar a IA.
    await sleep(100);
    expect(queryFn).not.toHaveBeenCalled();
  } finally {
    await app.stop();
  }
});
