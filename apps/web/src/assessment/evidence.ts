import type { CriterionResult } from "@tino/core";

/** Divide a resposta em trechos; `criterion` é o índice do critério cuja evidência marca o trecho. */
export function markEvidence(text: string, criteria: CriterionResult[]): { text: string; criterion: number | null }[] {
  const marks: { start: number; end: number; criterion: number }[] = [];
  criteria.forEach((result, criterion) => {
    const evidence = result.evidence.trim();
    if (evidence === "") return;
    const pattern = evidence.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const found = new RegExp(pattern).exec(text);
    if (found === null) return;
    const start = found.index;
    const end = start + found[0].length;
    if (marks.some((m) => start < m.end && m.start < end)) return;
    marks.push({ start, end, criterion });
  });
  marks.sort((a, b) => a.start - b.start);

  const segments: { text: string; criterion: number | null }[] = [];
  let cursor = 0;
  for (const mark of marks) {
    if (mark.start > cursor) segments.push({ text: text.slice(cursor, mark.start), criterion: null });
    segments.push({ text: text.slice(mark.start, mark.end), criterion: mark.criterion });
    cursor = mark.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), criterion: null });
  return segments;
}
