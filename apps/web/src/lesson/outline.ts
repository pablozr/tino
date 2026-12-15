import type { ExerciseKind } from "@tino/core";
import { lessonMessages } from "./messages.ts";

type OutlineEntry = { anchor: string; label: string; line?: number };
type OutlineMessages = (typeof lessonMessages)["pt"];

function headingAnchor(text: string): string {
  const slug = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "secao";
}

// `line` é a linha (1-based) do `###` na explicação, para o markdown achar a própria âncora.
export function lessonOutline(explanation: string, kind: ExerciseKind, hasCheck: boolean, t: OutlineMessages = lessonMessages.pt): OutlineEntry[] {
  const used = new Set(["exemplo", "exercicio", "checagem"]);
  const entries: OutlineEntry[] = [];
  let fence: string | null = null;
  explanation.replace(/\r\n?/g, "\n").split("\n").forEach((text, index) => {
    const marker = /^\s{0,3}(```|~~~)/.exec(text)?.[1] ?? null;
    const label = fence === null ? /^### +(.+?) *#*\s*$/.exec(text)?.[1] : undefined;
    if (fence === null) fence = marker;
    else if (marker === fence) fence = null;
    if (!label) return;
    const base = headingAnchor(label);
    let anchor = base;
    for (let n = 2; used.has(anchor); n++) anchor = `${base}-${n}`;
    used.add(anchor);
    entries.push({ anchor, label, line: index + 1 });
  });
  entries.push({ anchor: "exemplo", label: t.outline.example });
  entries.push({ anchor: "exercicio", label: t.outline.exercise(t.kinds[kind]) });
  if (hasCheck) entries.push({ anchor: "checagem", label: t.outline.check });
  return entries;
}
