import type { Course, SessionDraft, TutorErrorKind, TutorEvent, TutorPort } from "@tino/core";

/** Orientador controlável para testes de caso de uso: resposta de sessão fixa e eventos de chat dados. */
export function createScriptedTutor(script: {
  session?: SessionDraft | { error: TutorErrorKind };
  chat?: TutorEvent[];
  map?: Course | { error: TutorErrorKind };
}): TutorPort & { sessionCalls: number; chatCalls: number; mapCalls: number } {
  const tutor = {
    sessionCalls: 0,
    chatCalls: 0,
    mapCalls: 0,
    async *chat() {
      tutor.chatCalls++;
      for (const ev of script.chat ?? []) yield ev;
    },
    async generateSession() {
      tutor.sessionCalls++;
      const session = script.session;
      if (!session) return { ok: false as const, error: { kind: "unknown" as const, message: "sem script" } };
      if ("error" in session) return { ok: false as const, error: { kind: session.error, message: "falhou" } };
      return { ok: true as const, value: session };
    },
    async buildConceptMap() {
      tutor.mapCalls++;
      const map = script.map;
      if (!map) return { ok: false as const, error: { kind: "unknown" as const, message: "sem script" } };
      if ("error" in map) return { ok: false as const, error: { kind: map.error, message: "falhou" } };
      return { ok: true as const, value: map };
    },
    status: () => ({ apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null }),
    close: async () => {},
  };
  return tutor;
}
