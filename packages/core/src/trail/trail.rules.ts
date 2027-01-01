import type { Course } from "../course/course.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import { conceptLevel, conceptStats } from "../profile/profile-assessments.rules.ts";
import type { BuildTrailInput, ResolvedTrailUnit, Trail, TrailNode, TrailNodeState, TrailUnit } from "./trail.types.ts";

/** Rótulo de um conceito que só tem id: o id com espaços no lugar dos hífens. */
export function conceptLabel(id: string): string {
  return id.replaceAll("-", " ");
}

/**
 * Unidades com os nós resolvidos (aula escrita vence o plano); os requires ainda podem apontar para fora do curso.
 * Usada pela trilha e pelo índice.
 */
export function resolveTrailUnits(course: Course, lessons: ReadonlyMap<string, Pick<Lesson, "concepts">>): ResolvedTrailUnit[] {
  const planned = new Map<string, { label: string; requires: string[] }>();
  for (const item of course.outline) {
    for (const c of item.concepts ?? []) planned.set(c.id, { label: c.label, requires: c.requires ?? [] });
  }

  const seen = new Set<string>();
  const units: ResolvedTrailUnit[] = [];
  for (const item of course.outline) {
    const ids = lessons.get(item.id)?.concepts ?? item.concepts?.map((c) => c.id) ?? [];
    const itemRequires = [...new Set((item.concepts ?? []).flatMap((c) => c.requires ?? []))];
    const nodes: Omit<TrailNode, "state">[] = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const known = planned.get(id);
      nodes.push({ id, label: known?.label ?? conceptLabel(id), requires: known?.requires ?? itemRequires, lessonOnly: false });
    }
    if (nodes.length === 0) nodes.push({ id: item.id, label: item.title, requires: [], lessonOnly: true });
    units.push({ item, nodes });
  }
  return units;
}

/**
 * Por aula, os pré-requisitos do plano que nenhum nó dela carrega mais: a aula escrita (dela ou da base) trocou os conceitos.
 * Não procura substituto por nome; só diz o que o plano declarava e em que aula.
 */
export function unlinkedRequires(course: Course, lessons: ReadonlyMap<string, Pick<Lesson, "concepts">>): Map<string, NonNullable<TrailUnit["unlinked"]>> {
  const planned = new Map(course.outline.flatMap((item) => (item.concepts ?? []).map((c) => [c.id, { concept: c.label, lessonId: item.id, title: item.title }] as const)));
  const units = resolveTrailUnits(course, lessons);
  const exists = new Set(units.flatMap((u) => u.nodes.map((n) => n.id)));
  const unlinked = new Map<string, NonNullable<TrailUnit["unlinked"]>>();
  for (const { item, nodes } of units) {
    const kept = new Set(nodes.flatMap((n) => n.requires).filter((id) => exists.has(id)));
    const lost = [...new Set((item.concepts ?? []).flatMap((c) => c.requires ?? []))].flatMap((id) => {
      const base = planned.get(id);
      return base && base.lessonId !== item.id && !kept.has(id) ? [base] : [];
    });
    if (lost.length > 0) unlinked.set(item.id, lost);
  }
  return unlinked;
}

/** Aulas escritas do curso por lessonRefKey, com os conceitos que contam para as notas: os da aula escrita vencem os do plano. */
export function writtenLessonConcepts(course: Course, lessons: ReadonlyMap<string, Pick<Lesson, "title" | "concepts">>): Map<string, Pick<Lesson, "title" | "concepts">> {
  const written = new Map<string, Pick<Lesson, "title" | "concepts">>();
  for (const item of course.outline) {
    const lesson = lessons.get(item.id);
    if (lesson === undefined) continue;
    written.set(lessonRefKey({ courseId: course.id, lessonId: item.id }), {
      title: lesson.title,
      concepts: lesson.concepts ?? item.concepts?.map((c) => c.id),
    });
  }
  return written;
}

/**
 * Trilha de conceitos de um curso: o plano declara os conceitos e suas dependências, a aula escrita pode
 * trocar a lista, as notas dizem o que está firme ou frágil e as aulas concluídas liberam o resto.
 */
export function buildTrail({ course, lessons, otherLessons, assessments, completedLessonIds, reviewState, now }: BuildTrailInput): Trail {
  const units = resolveTrailUnits(course, lessons);

  const exists = new Set(units.flatMap((u) => u.nodes.map((n) => n.id)));
  for (const unit of units) {
    unit.nodes = unit.nodes.map((n) => ({ ...n, requires: n.requires.filter((r) => exists.has(r)) }));
  }

  const statsLessons = new Map([...otherLessons, ...writtenLessonConcepts(course, lessons)]);
  const stats = new Map(conceptStats(assessments, statsLessons, reviewState, now).map((s) => [s.concept, s]));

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
      state = conceptLevel(stat);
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
