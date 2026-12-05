import type { z } from "zod";
import type { VaultPort } from "../ports/vault.port.ts";
import type { indexStatusSchema, searchQuerySchema } from "./index.schema.ts";

export type SearchQuery = z.input<typeof searchQuerySchema>;

export type SearchHit = {
  path: string;
  kind: "lesson" | "course" | "discovery";
  courseId: string | null;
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

export type IndexStatus = z.infer<typeof indexStatusSchema>;

/** O que o índice precisa do vault: o manifesto com hashes e os leitores de cada tipo de documento. */
export type IndexSource = Pick<VaultPort, "manifest" | "readCourse" | "readLesson" | "listSessions" | "readToday" | "readProgress" | "readDiscovery" | "listAssessments" | "readReviewState">;

/** Dependência direta entre conceitos, como declarada no plano de um curso. */
export type ConceptPrerequisite = { conceptId: string; requiresId: string; requiresLabel: string };
