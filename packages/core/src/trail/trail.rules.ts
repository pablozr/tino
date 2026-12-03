import type { Assessment } from "../assessment/assessment.types.ts";
import type { Course } from "../course/course.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import { conceptStats, FIRM_MIN_AVERAGE, FIRM_MIN_COUNT, FRAGILE_MAX_AVERAGE } from "../profile/profile-assessments.rules.ts";
import type { Trail, TrailNode, TrailNodeState, TrailUnit } from "./trail.types.ts";

export type BuildTrailInput = {
  course: Course;
  /** Aulas escritas deste curso, por lessonId. */
  lessons: ReadonlyMap<string, Lesson>;
  /** Aulas avaliadas de outros cursos, por lessonRefKey. */
  otherLessons: ReadonlyMap<string, Pick<Lesson, "title" | "concepts">>;
  assessments: Assessment[];
  completedLessonIds: ReadonlySet<string>;
};

/**
 * Trilha de conceitos de um curso: o plano declara os conceitos e suas dependências, a aula escrita pode
 * trocar a lista, as notas dizem o que está firme ou frágil e as aulas concluídas liberam o resto.
 */
export function buildTrail({ course, lessons, otherLessons, assessments, completedLessonIds }: BuildTrailInput): Trail {
  const planned = new Map<string, { label: string; requires: string[] }>();
  for (const item of course.outline) {
    for (const c of item.concepts ?? []) planned.set(c.id, { label: c.label, requires: c.requires ?? [] });
  }

  const seen = new Set<string>();
  const units: { item: Course["outline"][number]; ids: string[]; lessonOnly: boolean; nodes: Omit<TrailNode, "state">[] }[] = [];
  for (const item of course.outline) {
    const ids = lessons.get(item.id)?.concepts ?? item.concepts?.map((c) => c.id) ?? [];
    const itemRequires = [...new Set((item.concepts ?? []).flatMap((c) => c.requires ?? []))];
    const nodes: Omit<TrailNode, "state">[] = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const known = planned.get(id);
      nodes.push({ id, label: known?.label ?? id.replaceAll("-", " "), requires: known?.requires ?? itemRequires, lessonOnly: false });
    }
    const lessonOnly = nodes.length === 0;
    if (lessonOnly) nodes.push({ id: item.id, label: item.title, requires: [], lessonOnly: true });
    units.push({ item, ids, lessonOnly, nodes });
  }

  const exists = new Set(units.flatMap((u) => u.nodes.map((n) => n.id)));
  for (const unit of units) {
    unit.nodes = unit.nodes.map((n) => ({ ...n, requires: n.requires.filter((r) => exists.has(r)) }));
  }

  const statsLessons = new Map(otherLessons);
  for (const item of course.outline) {
    const lesson = lessons.get(item.id);
    if (lesson === undefined) continue;
    statsLessons.set(lessonRefKey({ courseId: course.id, lessonId: item.id }), {
      title: lesson.title,
      concepts: lesson.concepts ?? item.concepts?.map((c) => c.id),
    });
  }
  const stats = new Map(conceptStats(assessments, statsLessons).map((s) => [s.concept, s]));

  const completed = new Set<string>();
  for (const unit of units) {
    if (!completedLessonIds.has(unit.item.id)) continue;
    for (const node of unit.nodes) completed.add(node.id);
  }

  const byId = new Map(units.flatMap((u) => u.nodes.map((n) => [n.id, { node: n, title: u.item.title }] as const)));
  const states = new Map<string, TrailNodeState>();
  const visiting = new Set<string>();
  const stateOf = (id: string): TrailNodeState => {
    const known = states.get(id);
    if (known !== undefined) return known;
    const { node, title } = byId.get(id)!;
    const stat = stats.get(node.lessonOnly ? title : id);
    let state: TrailNodeState;
    if (stat !== undefined) {
      if (stat.average >= FIRM_MIN_AVERAGE && stat.count >= FIRM_MIN_COUNT) state = "firme";
      else if (stat.average < FRAGILE_MAX_AVERAGE) state = "fragil";
      else state = "andamento";
    } else if (completed.has(id)) {
      state = "andamento";
    } else if (visiting.has(id)) {
      return "trancado";
    } else {
      visiting.add(id);
      const open = node.requires.every((r) => ["firme", "andamento"].includes(stateOf(r)));
      visiting.delete(id);
      state = open ? "liberado" : "trancado";
    }
    states.set(id, state);
    return state;
  };

  const trailUnits: TrailUnit[] = units.map(({ item, nodes }) => ({
    lessonId: item.id,
    title: item.title,
    written: lessons.has(item.id),
    nodes: nodes.map((n) => ({ ...n, state: stateOf(n.id) })),
  }));

  const flat = trailUnits.flatMap((u) => u.nodes.map((n) => ({ lessonId: u.lessonId, node: n })));
  const target = flat.find((f) => f.node.state === "liberado") ?? flat.find((f) => f.node.state === "andamento");
  const withConcepts = course.outline.filter((i) => i.concepts !== undefined).length;

  return {
    courseId: course.id,
    title: course.title,
    mapped: withConcepts === 0 ? "none" : withConcepts === course.outline.length ? "full" : "partial",
    units: trailUnits,
    next: target ? { lessonId: target.lessonId, nodeId: target.node.id } : null,
  };
}
