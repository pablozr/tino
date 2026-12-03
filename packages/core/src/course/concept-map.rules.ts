import type { Lesson } from "../lesson/lesson.types.ts";
import type { Issue, Result } from "../shared/result.types.ts";
import { issuesFromZod } from "../shared/zod.rules.ts";
import { courseSchema } from "./course.schema.ts";
import type { ConceptMapDraft, ConceptMapTarget, Course } from "./course.types.ts";

/**
 * Um alvo por item do plano sem conceitos, na ordem do plano. `mustInclude` são os conceitos da aula já escrita
 * que ainda não pertencem a outro item: os fixos e os alvos anteriores já cobrem os demais.
 */
export function conceptMapTargets(course: Course, lessons: ReadonlyMap<string, Lesson>): ConceptMapTarget[] {
  const taken = new Set(course.outline.flatMap((item) => (item.concepts ?? []).map((c) => c.id)));
  const targets: ConceptMapTarget[] = [];
  for (const item of course.outline) {
    if (item.concepts !== undefined) continue;
    const mustInclude = (lessons.get(item.id)?.concepts ?? []).filter((id) => !taken.has(id));
    for (const id of mustInclude) taken.add(id);
    targets.push({ id: item.id, title: item.title, mustInclude });
  }
  return targets;
}

/** Junta o rascunho ao plano mantendo os itens que já tinham conceitos; recusa o que mexe nos alvos ou quebra o grafo. */
export function applyConceptMap(course: Course, lessons: ReadonlyMap<string, Lesson>, draft: ConceptMapDraft): Result<Course, Issue[]> {
  const targets = conceptMapTargets(course, lessons);
  const sameIds = draft.outline.length === targets.length && draft.outline.every((d, i) => d.id === targets[i]!.id);
  if (!sameIds) {
    return { ok: false, error: [{ path: "outline", message: `O rascunho deve trazer exatamente estes itens, nesta ordem: ${targets.map((t) => t.id).join(", ")}.` }] };
  }

  const issues: Issue[] = [];
  draft.outline.forEach((d, i) => {
    const declared = new Set(d.concepts.map((c) => c.id));
    const missing = targets[i]!.mustInclude.filter((id) => !declared.has(id));
    if (missing.length > 0) {
      issues.push({ path: `outline.${i}.concepts`, message: `O item ${d.id} precisa incluir os conceitos da aula: ${missing.join(", ")}.` });
    }
  });
  if (issues.length > 0) return { ok: false, error: issues };

  const byId = new Map(draft.outline.map((d) => [d.id, d.concepts]));
  const merged = { ...course, outline: course.outline.map((item) => (item.concepts !== undefined ? item : { ...item, concepts: byId.get(item.id) })) };
  const parsed = courseSchema.safeParse(merged);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: issuesFromZod(parsed.error) };
}
