import type { z } from "zod";
import type { VaultPort } from "../ports/vault.port.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import type { searchQuerySchema } from "./index.schema.ts";

export type SearchQuery = z.input<typeof searchQuerySchema>;

export type SearchHit = {
  kind: "lesson" | "course";
  courseId: string;
  lessonId: string | null;
  title: string;
  snippet: string;
  score: number;
};

export type IndexSyncReport = {
  scanned: number;
  added: number;
  updated: number;
  removed: number;
  invalid: number;
  durationMs: number;
};

export type IndexStatus = {
  state: "empty" | "syncing" | "ready" | "degraded";
  documents: number;
  lastSyncAt: string | null;
  error: string | null;
};

/** Em cada aresta, `from` exige `to`. */
export type ConceptGraph = {
  concepts: { id: string; lessons: LessonRef[] }[];
  edges: { from: string; to: string; source: "lesson-prerequisite" }[];
};

/** O que o índice precisa do vault: o manifesto com hashes e os leitores de cada tipo de documento. */
export type IndexSource = Pick<VaultPort, "manifest" | "readCourse" | "readLesson" | "listSessions" | "readToday" | "readProgress">;
