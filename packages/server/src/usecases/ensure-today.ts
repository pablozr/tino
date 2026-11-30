import { buildFallbackSession, canReplaceSession, materializeDraft, pickNextLesson, pickRecallSource, toLocalDate } from "@tino/core";
import type { TodaySession, TutorErrorKind, TutorPort, VaultPort } from "@tino/core";

const STALE_RUNNING_MS = 5 * 60 * 1000;
const DEFAULT_DAILY_MINUTES = 25;

const NOTICES: Record<TutorErrorKind, string> = {
  limit: "O orientador não respondeu (limite do plano). Sessão montada pelo app.",
  auth: "O orientador não está autenticado. Sessão montada pelo app.",
  network: "Sem conexão com o orientador. Sessão montada pelo app.",
  invalid: "O orientador devolveu uma sessão inválida. Sessão montada pelo app.",
  timeout: "O orientador demorou demais. Sessão montada pelo app.",
  unknown: "O orientador não respondeu. Sessão montada pelo app.",
};

/** Garante a sessão do dia; chamadas simultâneas esperam a mesma execução. */
export function createEnsureToday(deps: { vault: VaultPort; tutor: TutorPort; now: () => Date; log: (message: string) => void }): { ensure(): Promise<void> } {
  const { vault, tutor, now, log } = deps;
  let inflight: Promise<void> | null = null;

  function failed(session: TodaySession, errorKind: TutorErrorKind | null): TodaySession {
    return {
      ...session,
      notice: errorKind === null ? session.notice : NOTICES[errorKind],
      generation: { ...session.generation, state: "failed", finishedAt: now().toISOString(), errorKind },
    };
  }

  async function buildFallback(date: string): Promise<TodaySession> {
    const [{ courses }, progress, plan] = await Promise.all([vault.listCourses(), vault.readProgress(), vault.readPlan()]);
    const recallRef = pickRecallSource(progress);
    const recallLesson = recallRef ? await vault.readLesson(recallRef) : null;
    const recall = recallRef && recallLesson?.ok && recallLesson.value.check ? { ref: recallRef, title: recallLesson.value.title, check: recallLesson.value.check } : null;
    return buildFallbackSession({ date, nextLesson: pickNextLesson(courses, progress, plan?.currentCourse), recall, reason: null });
  }

  async function generate(session: TodaySession, date: string): Promise<void> {
    const dailyMinutes = (await vault.readPlan())?.dailyMinutes ?? DEFAULT_DAILY_MINUTES;
    const running: TodaySession = { ...session, generation: { state: "running", attemptedAt: now().toISOString(), finishedAt: null, errorKind: null } };
    await vault.writeToday(running);

    let result: Awaited<ReturnType<TutorPort["generateSession"]>>;
    try {
      result = await tutor.generateSession({ date, dailyMinutes, signal: AbortSignal.timeout(STALE_RUNNING_MS) });
    } catch (err) {
      log(`generateSession falhou: ${err instanceof Error ? err.message : String(err)}`);
      result = { ok: false, error: { kind: "unknown", message: "falha inesperada" } };
    }
    if (!result.ok) {
      await vault.writeToday(failed(running, result.error.kind));
      return;
    }

    const { courses } = await vault.listCourses();
    const draft = materializeDraft(result.value, courses, date, dailyMinutes);
    const current = (await vault.readToday()) ?? running;
    if (!draft.ok) {
      log(`rascunho da sessão inválido: ${draft.error.message}`);
      await vault.writeToday(failed(current, "invalid"));
      return;
    }
    if (!canReplaceSession(current)) {
      await vault.writeToday(failed(current, null));
      return;
    }
    const finishedAt = now().toISOString();
    await vault.writeToday({ ...draft.value, generation: { state: "done", attemptedAt: running.generation.attemptedAt, finishedAt, errorKind: null } });
  }

  async function run(): Promise<void> {
    const today = toLocalDate(now());
    let session = await vault.readToday();
    if (session && session.date !== today) {
      await vault.archiveToday();
      session = null;
    }
    const profile = await vault.readProfile();

    if (session === null) {
      session = await buildFallback(today);
      await vault.writeToday(session);
      if (profile === null) return;
      await generate(session, today);
      return;
    }

    const { state, attemptedAt } = session.generation;
    if (state === "running") {
      if (attemptedAt !== null && now().getTime() - new Date(attemptedAt).getTime() > STALE_RUNNING_MS) {
        await vault.writeToday(failed(session, "timeout"));
      }
      return;
    }
    if (state === "skipped" && profile !== null) await generate(session, today);
  }

  return {
    ensure() {
      inflight ??= run().finally(() => {
        inflight = null;
      });
      return inflight;
    },
  };
}
