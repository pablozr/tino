import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";

const traceIdSchema = z.string().regex(/^[a-f0-9]{32}$/);
const traceRowsSchema = z.array(z.object({
  trace_id: traceIdSchema,
  started_at: z.number().int().nonnegative(),
  accepted_at: z.number().int().nonnegative().nullable(),
}));

export function recordLangfuseTrace(file: string, origin: string, projectId: string, traceId: string, startedAt: number) {
  mkdirSync(dirname(file), { recursive: true });
  using db = new DatabaseSync(file, { timeout: 1_000 });
  db.exec(`
    CREATE TABLE IF NOT EXISTS langfuse_trace (
      origin TEXT NOT NULL,
      project_id TEXT NOT NULL,
      trace_id TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      accepted_at INTEGER,
      PRIMARY KEY (origin, project_id, trace_id)
    ) STRICT;
  `);
  db.prepare("INSERT INTO langfuse_trace (origin, project_id, trace_id, started_at) VALUES (?, ?, ?, ?)")
    .run(origin, projectId, traceIdSchema.parse(traceId), z.number().int().nonnegative().parse(startedAt));
}

export function readLangfuseTraces(db: DatabaseSync, origin: string, projectId: string, cutoff: number) {
  return traceRowsSchema.parse(db.prepare(`
    SELECT trace_id, started_at, accepted_at
    FROM langfuse_trace
    WHERE origin = ? AND project_id = ? AND started_at < ?
    ORDER BY started_at, trace_id
  `).all(origin, projectId, cutoff));
}
