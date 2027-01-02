import type { Course } from "../course/course.types.ts";
import type { DirectionBrief, DirectionRecord, DirectionResearch } from "../direction/direction.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import type { AbortSignalLike } from "../shared/abort.types.ts";
import type { Result } from "../shared/result.types.ts";
import type { SessionDraft, TutorErrorKind } from "../session/session.types.ts";
import type { ModelName } from "../tutor/models.types.ts";
import type { RunRecord } from "../tutor/run-record.types.ts";
import type { TutorContext, TutorEvent, TutorStatus } from "../tutor/tutor.types.ts";

export interface TutorPort {
  chat(input: {
    message: string;
    context: TutorContext;
    signal: AbortSignalLike;
    modelChoice?: { model: ModelName; effort: NonNullable<RunRecord["effort"]> };
    onEngine?: (engine: "codex", model: string) => void;
    onModel?: (model: string) => void;
  }): AsyncIterable<TutorEvent>;
  generateSession(input: {
    date: string;
    dailyMinutes: number;
    signal: AbortSignalLike;
  }): Promise<Result<SessionDraft, { kind: TutorErrorKind; message: string }>>;
  /** Monta os conceitos dos itens do plano que ainda não têm; devolve o curso com o mapa, sem gravar. */
  buildConceptMap(input: {
    course: Course;
    lessons: ReadonlyMap<string, Lesson>;
    signal: AbortSignalLike;
  }): Promise<Result<Course, { kind: TutorErrorKind; message: string }>>;
  /** Escreve e grava uma aula do plano, sem passar pelo chat. Falha não grava nada; aula que já existe conta como pronta. Usa a fila de escrita por conta própria. */
  prepareLesson(input: {
    courseId: string;
    lessonId: string;
    brief: string;
    signal: AbortSignalLike;
    /** `true` quando a escrita começa pesquisando na web; `false` quando é sem pesquisa ou ela falhou. */
    onResearch?: (researching: boolean) => void;
  }): Promise<Result<null, { kind: TutorErrorKind; message: string }>>;
  /** Escreve e grava o curso com o plano, sem passar pelo chat. Curso que já existe conta como pronto. Usa a fila de escrita por conta própria. */
  createCourse(input: { courseId: string; brief: string; signal: AbortSignalLike }): Promise<Result<null, { kind: TutorErrorKind; message: string }>>;
  /** Pesquisa na web só com `brief`; `previous` faz a pesquisa dizer o que mudou. Não grava. */
  researchDirection(input: {
    brief: DirectionBrief;
    previous: DirectionRecord | null;
    signal: AbortSignalLike;
  }): Promise<Result<DirectionResearch, { kind: TutorErrorKind; message: string }>>;
  status(): TutorStatus;
  close(): Promise<void>;
}
