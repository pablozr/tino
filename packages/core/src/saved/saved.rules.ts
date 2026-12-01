import { toLocalDate } from "../shared/date.rules.ts";
import type { Issue, Result } from "../shared/result.types.ts";
import { issuesFromZod } from "../shared/zod.rules.ts";
import { slugify } from "../discovery/discovery.rules.ts";
import { savedItemSchema, savedUrlSchema } from "./saved.schema.ts";
import type { SavedDraft, SavedItem, SavedUpdate } from "./saved.types.ts";

/** O texto inteiro, aparado e sem espaço interno, quando é um link http(s) válido. */
export function savedLinkUrl(text: string): string | null {
  const trimmed = text.trim();
  if (/\s/.test(trimmed)) return null;
  const parsed = savedUrlSchema.safeParse(trimmed);
  return parsed.success ? parsed.data : null;
}

export function newSavedItem({ text, pageTitle, now }: { text: string; pageTitle: string | null; now: Date }): SavedDraft {
  const url = savedLinkUrl(text);
  const collapsed = text.trim().replace(/\s+/g, " ");
  const hostAndPath = url?.match(/^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)/);
  const title = url
    ? (pageTitle?.slice(0, 300) ?? `${hostAndPath?.[1] ?? url}${(hostAndPath?.[2] ?? "").replace(/\/$/, "")}`)
    : collapsed.length > 300
      ? `${collapsed.slice(0, 299)}…`
      : collapsed;
  return {
    kind: url ? "link" : "note",
    url,
    title,
    savedAt: now.toISOString(),
    courseId: null,
    status: "open",
    resolvedAt: null,
    ref: null,
  };
}

export function savedFileName(draft: SavedDraft): string {
  return `${toLocalDate(new Date(draft.savedAt))}-${slugify(draft.title, "guardado")}`;
}

export function applySavedUpdate(item: SavedItem, update: SavedUpdate, now: Date): Result<SavedItem, Issue[]> {
  if (item.status !== "open") return { ok: false, error: [{ message: "O guardado já foi resolvido." }] };
  if (update.ref !== undefined && update.status === undefined) return { ok: false, error: [{ path: "ref", message: "ref exige status." }] };
  if ((update.status === "lesson" || update.status === "course") && update.ref === undefined) {
    return { ok: false, error: [{ path: "ref", message: "status lesson ou course exige ref." }] };
  }
  const next = {
    ...item,
    ...(update.title !== undefined && { title: update.title }),
    ...(update.courseId !== undefined && { courseId: update.courseId }),
    ...(update.status !== undefined && { status: update.status, ref: update.ref ?? null, resolvedAt: now.toISOString() }),
  };
  const parsed = savedItemSchema.safeParse(next);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: issuesFromZod(parsed.error) };
}
