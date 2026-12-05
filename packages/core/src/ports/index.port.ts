import type { ConceptPrerequisite, IndexStatus, IndexSyncReport, SearchHit, SearchQuery } from "../index/index.types.ts";
import type { RecurringMistake, RecurringMistakesQuery } from "../mistake/mistake.types.ts";
import type { StudyHistory } from "../progress/history.types.ts";

export interface IndexPort {
  sync(): Promise<IndexSyncReport>;
  rebuild(): Promise<IndexSyncReport>;
  markDirty(): void;
  history(input: { since: string | null }): Promise<StudyHistory>;
  /** Lança se o índice estiver degradado. */
  search(input: SearchQuery): Promise<SearchHit[]>;
  /** União das dependências diretas em todos os cursos; vazio com índice degradado. */
  conceptPrerequisites(conceptIds: string[]): Promise<ConceptPrerequisite[]>;
  /** Vazio com índice degradado. */
  recurringMistakes(input: RecurringMistakesQuery): Promise<RecurringMistake[]>;
  status(): IndexStatus;
  close(): void;
}
