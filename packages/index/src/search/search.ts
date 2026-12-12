import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { searchQuerySchema } from "@tino/core";
import type { SearchHit, SearchQuery } from "@tino/core";
import { toFtsQuery } from "./fts-query.ts";

const rowSchema = z.object({
  path: z.string(),
  kind: z.enum(["lesson", "course", "discovery"]),
  course_id: z.string().nullable(),
  lesson_id: z.string().nullable(),
  title: z.string(),
  snippet: z.string(),
  score: z.number(),
});

/** Quanto maior o `score`, melhor. O título pesa 5 vezes o corpo. */
export function searchDocuments(db: DatabaseSync, input: SearchQuery): SearchHit[] {
  const query = searchQuerySchema.parse(input);
  const match = toFtsQuery(query.text);
  if (match === null) return [];

  const filters: string[] = [];
  const params: (string | number)[] = [match];
  if (query.kinds) {
    filters.push(`AND kind IN (${query.kinds.map(() => "?").join(", ")})`);
    params.push(...query.kinds);
  }
  if (query.courseId) {
    filters.push("AND course_id = ?");
    params.push(query.courseId);
  }
  params.push(query.limit, query.offset ?? 0);

  const rows = db
    .prepare(
      `SELECT path, kind, course_id, lesson_id, title, snippet(search, 5, '«', '»', '…', 12) AS snippet,
              -bm25(search, 0, 0, 0, 0, 5, 1) AS score
       FROM search WHERE search MATCH ? ${filters.join(" ")}
       ORDER BY score DESC, rowid LIMIT ? OFFSET ?`,
    )
    .all(...params);
  return z.array(rowSchema).parse(rows).map((row) => ({
    path: row.path,
    kind: row.kind,
    courseId: row.course_id,
    lessonId: row.lesson_id,
    title: row.title,
    snippet: row.snippet,
    score: row.score,
  }));
}
