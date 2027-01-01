import { describe, expect, it } from "vitest";
import { savedAge, savedHint } from "./format.ts";

const card = { id: "a", kind: "lesson" as const, title: "T", minutes: 12, lessonRef: null, scheduledFor: null, completedAt: null, result: null, saved: null };

describe("savedAge", () => {
  const now = new Date(2026, 10, 30, 12);
  it("descreve as quatro faixas", () => {
    expect(savedAge(new Date(2026, 10, 30, 11, 30).toISOString(), now, "pt")).toBe("guardado agora");
    expect(savedAge(new Date(2026, 10, 30, 8).toISOString(), now, "pt")).toBe("guardado hoje");
    expect(savedAge(new Date(2026, 10, 29, 20).toISOString(), now, "pt")).toBe("guardado ontem");
    expect(savedAge(new Date(2026, 10, 27, 9).toISOString(), now, "pt")).toBe("guardado há 3 dias");
  });
});

describe("savedHint", () => {
  const now = new Date(2026, 10, 30, 12);
  const savedAt = new Date(2026, 10, 27, 9).toISOString();
  const link = { ...card, kind: "saved" as const, saved: { id: "x", kind: "link" as const, url: "https://www.youtube.com/watch?v=x", savedAt } };
  it("sem estudo diz a origem; com estudo, só a idade", () => {
    expect(savedHint(link, now, true, "pt")).toBe("youtube.com · guardado há 3 dias");
    expect(savedHint({ ...link, saved: { ...link.saved, kind: "note", url: null } }, now, true, "pt")).toBe("nota · guardado há 3 dias");
    expect(savedHint(link, now, false, "pt")).toBe("guardado há 3 dias");
  });
});

describe("em inglês", () => {
  const now = new Date(2026, 10, 30, 12);

  it("descreve a idade e a origem do que foi guardado", () => {
    expect(savedAge(new Date(2026, 10, 30, 11, 30).toISOString(), now, "en")).toBe("saved just now");
    expect(savedAge(new Date(2026, 10, 30, 8).toISOString(), now, "en")).toBe("saved today");
    expect(savedAge(new Date(2026, 10, 29, 20).toISOString(), now, "en")).toBe("saved yesterday");
    const saved = { id: "x", kind: "note" as const, url: null, savedAt: new Date(2026, 10, 27, 9).toISOString() };
    expect(savedHint({ ...card, kind: "saved", saved }, now, true, "en")).toBe("note · saved 3 days ago");
  });
});
