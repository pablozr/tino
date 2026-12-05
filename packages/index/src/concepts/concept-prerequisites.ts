import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { ConceptPrerequisite } from "@tino/core";

const rowSchema = z.object({ concept_id: z.string(), requires_id: z.string(), requires_label: z.string() });

/** Arestas diretas de todos os cursos; o rótulo do requisito vem do curso que declara esse conceito, se houver. */
export function readConceptPrerequisites(db: DatabaseSync, conceptIds: string[]): ConceptPrerequisite[] {
  if (conceptIds.length === 0) return [];
  const marks = conceptIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT r.concept_id, r.requires_id,
         COALESCE((SELECT c.label FROM concept_requires c WHERE c.concept_id = r.requires_id ORDER BY c.course_id LIMIT 1), MIN(r.requires_label)) AS requires_label
       FROM concept_requires r WHERE r.concept_id IN (${marks})
       GROUP BY r.concept_id, r.requires_id ORDER BY r.concept_id, r.requires_id`,
    )
    .all(...conceptIds);
  return z.array(rowSchema).parse(rows).map((row) => ({ conceptId: row.concept_id, requiresId: row.requires_id, requiresLabel: row.requires_label }));
}
