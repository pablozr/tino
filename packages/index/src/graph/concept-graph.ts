import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { ConceptGraph } from "@tino/core";

const conceptRowSchema = z.object({ concept_id: z.string(), course_id: z.string(), lesson_id: z.string() });
const edgeRowSchema = z.object({ from_concept: z.string(), to_concept: z.string(), source: z.literal("lesson-prerequisite") });

/** Conceitos com suas aulas e as arestas derivadas dos pré-requisitos; `courseId` restringe a um curso. */
export function readConceptGraph(db: DatabaseSync, courseId?: string): ConceptGraph {
  const course = courseId ?? "";
  const conceptRows = z
    .array(conceptRowSchema)
    .parse(
      db
        .prepare(
          `SELECT concept_id, course_id, lesson_id FROM lesson_concepts
           WHERE (? = '' OR course_id = ?) ORDER BY concept_id, course_id, lesson_id`,
        )
        .all(course, course),
    );
  const edgeRows = z
    .array(edgeRowSchema)
    .parse(
      db
        .prepare(
          `SELECT from_concept, to_concept, source FROM concept_edges
           WHERE (? = '' OR from_concept IN (SELECT concept_id FROM lesson_concepts WHERE course_id = ?))
           ORDER BY from_concept, to_concept`,
        )
        .all(course, course),
    );

  const concepts = new Map<string, ConceptGraph["concepts"][number]>();
  for (const row of conceptRows) {
    const concept = concepts.get(row.concept_id) ?? { id: row.concept_id, lessons: [] };
    concept.lessons.push({ courseId: row.course_id, lessonId: row.lesson_id });
    concepts.set(row.concept_id, concept);
  }
  return { concepts: [...concepts.values()], edges: edgeRows.map((row) => ({ from: row.from_concept, to: row.to_concept, source: row.source })) };
}
