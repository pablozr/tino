import { afterEach, describe, expect, it } from "vitest";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createFakeTutor } from "./fake-tutor.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

describe("createFakeTutor", () => {
  it("conversa em 3 pedaços de texto, com status antes e uma ação", async () => {
    const { vault } = await vaults.make();
    const events = [];
    const context = { mode: "normal" as const, recent: [] };
    for await (const ev of createFakeTutor({ vault }).chat({ message: "oi", context, signal: new AbortController().signal })) events.push(ev);

    expect(events.map((e) => e.type)).toEqual(["status", "text", "text", "text", "action"]);
    expect(events.filter((e) => e.type === "text").map((e) => e.text).join("")).toBe("Modo de teste.");
  });

  it("monta a sessão com a revisão da última aula e a próxima aula pendente", async () => {
    const { vault } = await vaults.make();
    const result = await createFakeTutor({ vault }).generateSession({ date: "2026-11-30", dailyMinutes: 25, signal: new AbortController().signal });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.items.map((i) => [i.kind, i.lessonRef.lessonId])).toEqual([
      ["recall", "01-primeira"],
      ["lesson", "02-segunda"],
    ]);
  });
});
