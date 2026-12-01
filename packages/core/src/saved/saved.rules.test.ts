import { describe, expect, it } from "vitest";
import { savedItemSchema } from "./saved.schema.ts";
import { applySavedUpdate, newSavedItem, savedFileName, savedLinkUrl } from "./saved.rules.ts";
import type { SavedItem } from "./saved.types.ts";

const now = new Date(2026, 10, 30, 12);

const open = (): SavedItem => ({ id: "2026-11-30-ownership", ...newSavedItem({ text: "ownership em rust", pageTitle: null, now }) });

describe("newSavedItem", () => {
  it("guarda uma URL como link com o título da página", () => {
    const draft = newSavedItem({ text: " https://example.com/a ", pageTitle: "Um artigo", now });
    expect(draft).toMatchObject({ kind: "link", url: "https://example.com/a", title: "Um artigo", status: "open", courseId: null, resolvedAt: null, ref: null });
    expect(draft.savedAt).toBe(now.toISOString());
  });

  it("sem título da página usa host e caminho", () => {
    expect(newSavedItem({ text: "https://www.youtube.com/watch?v=x", pageTitle: null, now }).title).toBe("youtube.com/watch");
    expect(newSavedItem({ text: "https://example.com/", pageTitle: null, now }).title).toBe("example.com");
  });

  it("texto com espaço ou outro protocolo vira nota", () => {
    expect(newSavedItem({ text: "https://example.com muito bom", pageTitle: null, now })).toMatchObject({ kind: "note", url: null });
    expect(newSavedItem({ text: "ftp://x", pageTitle: null, now })).toMatchObject({ kind: "note", url: null, title: "ftp://x" });
    expect(savedLinkUrl("ftp://x")).toBeNull();
  });

  it("colapsa espaços e trunca nota longa em 300", () => {
    expect(newSavedItem({ text: "monads   em\n typescript", pageTitle: null, now }).title).toBe("monads em typescript");
    const title = newSavedItem({ text: "a".repeat(400), pageTitle: null, now }).title;
    expect(title).toHaveLength(300);
    expect(title.endsWith("…")).toBe(true);
  });
});

describe("savedFileName", () => {
  it("usa a data local e o slug do título", () => {
    expect(savedFileName(newSavedItem({ text: "Ownership em Rust", pageTitle: null, now }))).toBe("2026-11-30-ownership-em-rust");
  });

  it("título só com emoji cai no fallback guardado", () => {
    expect(savedFileName(newSavedItem({ text: "🦀🦀", pageTitle: null, now }))).toBe("2026-11-30-guardado");
  });
});

describe("applySavedUpdate", () => {
  const later = new Date(2026, 11, 1, 9);

  it("resolve um aberto em aula com ref válido", () => {
    const result = applySavedUpdate(open(), { status: "lesson", ref: "cursos/rust/05-ownership.md" }, later);
    expect(result).toMatchObject({ ok: true, value: { status: "lesson", ref: "cursos/rust/05-ownership.md", resolvedAt: later.toISOString() } });
  });

  it("aplica título e curso sem resolver", () => {
    const result = applySavedUpdate(open(), { title: "Ownership", courseId: "rust" }, later);
    expect(result).toMatchObject({ ok: true, value: { title: "Ownership", courseId: "rust", status: "open", resolvedAt: null } });
  });

  it("rejeita ref sem status e status de destino sem ref", () => {
    expect(applySavedUpdate(open(), { ref: "cursos/rust/05-ownership.md" }, later).ok).toBe(false);
    expect(applySavedUpdate(open(), { status: "course" }, later).ok).toBe(false);
  });

  it("rejeita guardado já resolvido", () => {
    const resolved = applySavedUpdate(open(), { status: "discarded" }, later);
    if (!resolved.ok) throw new Error("esperava ok");
    expect(applySavedUpdate(resolved.value, { title: "outro" }, later).ok).toBe(false);
  });

  it("rejeita aula com ref de COURSE.md", () => {
    expect(applySavedUpdate(open(), { status: "lesson", ref: "cursos/rust/COURSE.md" }, later).ok).toBe(false);
  });
});

describe("savedItemSchema", () => {
  it("rejeita link sem url e aberto com resolvedAt", () => {
    expect(savedItemSchema.safeParse({ ...open(), kind: "link" }).success).toBe(false);
    expect(savedItemSchema.safeParse({ ...open(), resolvedAt: now.toISOString() }).success).toBe(false);
  });
});
