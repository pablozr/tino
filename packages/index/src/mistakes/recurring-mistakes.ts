import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { recurringMistakesQuerySchema } from "@tino/core";
import type { RecurringMistake, RecurringMistakesQuery } from "@tino/core";

const topSchema = z.array(z.object({ mistake_id: z.string(), n: z.number(), last_at: z.string() }));
const labelSchema = z.object({ label: z.string() });
const lessonsSchema = z.array(z.object({ course_id: z.string(), lesson_id: z.string() }));

const SCOPE = "answered_at >= ? AND (? IS NULL OR course_id = ?) AND course_id NOT IN (SELECT value FROM json_each(?))";
const FILTER = `mistake_id = ? AND ${SCOPE}`;

/** Padrões que se repetem desde `since` (inclusive), do mais frequente para o menos; o rótulo é o da ocorrência mais recente. */
export function readRecurringMistakes(db: DatabaseSync, input: RecurringMistakesQuery): RecurringMistake[] {
  const { courseId = null, excludeCourseIds = [], since, limit, minCount } = recurringMistakesQuerySchema.parse(input);
  const scope = [since, courseId, courseId, JSON.stringify(excludeCourseIds)];
  const top = topSchema.parse(
    db
      .prepare(
        `SELECT mistake_id, COUNT(*) AS n, MAX(answered_at) AS last_at FROM mistakes
         WHERE ${SCOPE}
         GROUP BY mistake_id HAVING n >= ? ORDER BY n DESC, last_at DESC, mistake_id LIMIT ?`,
      )
      .all(...scope, minCount, limit),
  );
  const labelOf = db.prepare(`SELECT label FROM mistakes WHERE ${FILTER} ORDER BY answered_at DESC LIMIT 1`);
  const lessonsOf = db.prepare(
    `SELECT course_id, lesson_id FROM mistakes WHERE ${FILTER}
     GROUP BY course_id, lesson_id ORDER BY COUNT(*) DESC, MAX(answered_at) DESC`,
  );
  return top.map((row) => {
    const args = [row.mistake_id, ...scope];
    return {
      id: row.mistake_id,
      label: labelSchema.parse(labelOf.get(...args)).label,
      count: row.n,
      lastAt: row.last_at,
      lessons: lessonsSchema.parse(lessonsOf.all(...args)).map((l) => ({ courseId: l.course_id, lessonId: l.lesson_id })),
    };
  });
}
