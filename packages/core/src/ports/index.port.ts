import type { ConceptGraph, IndexStatus, IndexSyncReport, SearchHit, SearchQuery } from "../index/index.types.ts";
import type { StudyHistory } from "../progress/history.types.ts";

export interface IndexPort {
  sync(): Promise<IndexSyncReport>;
  rebuild(): Promise<IndexSyncReport>;
  markDirty(): void;
  history(input: { since: string | null }): Promise<StudyHistory>;
  /** Lança se o índice estiver degradado. */
  search(input: SearchQuery): Promise<SearchHit[]>;
  conceptGraph(input: { courseId?: string }): Promise<ConceptGraph>;
  status(): IndexStatus;
  close(): void;
}
