import type { AbortSignalLike } from "../shared/abort.types.ts";
import type { Result } from "../shared/result.types.ts";
import type { SessionDraft, TutorErrorKind } from "../session/session.types.ts";
import type { TutorContext, TutorEvent, TutorStatus } from "../tutor/tutor.types.ts";

export interface TutorPort {
  chat(input: { message: string; context: TutorContext; signal: AbortSignalLike }): AsyncIterable<TutorEvent>;
  generateSession(input: {
    date: string;
    dailyMinutes: number;
    signal: AbortSignalLike;
  }): Promise<Result<SessionDraft, { kind: TutorErrorKind; message: string }>>;
  status(): TutorStatus;
  close(): Promise<void>;
}
