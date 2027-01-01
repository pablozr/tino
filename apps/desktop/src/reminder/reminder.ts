import type { createReminderPreference } from "../config/reminder-preference";
import { reminderMessages } from "./messages";
import { localDay, reminderTime, shouldRemind } from "./should-remind";
import type { readRoutineDays, readStudyState } from "./study-state";

export function createReminder(deps: {
  preference: Pick<ReturnType<typeof createReminderPreference>, "read" | "markNotified">;
  routine: () => ReturnType<typeof readRoutineDays>;
  study: () => ReturnType<typeof readStudyState>;
  language: () => keyof typeof reminderMessages;
  notify: (notice: { title: string; content: string }, onClick: () => void) => void;
  open: () => void;
  now: () => Date;
}) {
  let running = false;
  // Também em memória: sem conseguir gravar, o aviso não repete a cada minuto.
  let notified: string | null = null;

  /** `days` nulo: a rotina ainda não foi lida, e a hora fica de fora. */
  function due(days: Awaited<ReturnType<typeof deps.routine>> | null, state: { waiting: boolean; studiedToday: boolean }): boolean {
    const preference = deps.preference.read();
    const now = deps.now();
    const time = days === null ? "00:00" : reminderTime(days, preference.time, now);
    const lastNotified = notified === localDay(now) ? notified : preference.lastNotified;
    return time !== null && shouldRemind({ ...preference, ...state, time, lastNotified, now });
  }

  async function tick(): Promise<void> {
    if (running) return;
    running = true;
    try {
      const anything = { waiting: true, studiedToday: false };
      // Antes de consultar o servidor: ligado e ainda sem aviso hoje.
      if (!due(null, anything)) return;
      const day = localDay(deps.now());
      // Relida a cada ciclo: a mudança da rotina vale sem reiniciar.
      const days = await deps.routine();
      if (!due(days, anything)) return;
      const state = await deps.study();
      // À meia-noite, a resposta ainda é de ontem: o próximo ciclo confere o dia novo.
      if (!state || localDay(deps.now()) !== day) return;
      // Sem rotina, o lembrete é só da revisão. A preferência é relida: pode ter mudado durante a consulta.
      const waiting = state.pending > 0 || (days.length > 0 && state.lesson);
      if (!due(days, { waiting, studiedToday: state.studiedToday })) return;
      notified = day;
      try {
        deps.preference.markNotified(notified);
      } catch {
        // Sem gravar, reabrir o app pode repetir o aviso; a memória cobre esta execução.
      }
      const text = reminderMessages[deps.language()];
      const notice = state.pending > 0
        ? { title: text.title, content: text.body(state.pending, state.minutes) }
        : { title: text.lesson.title, content: text.lesson.body };
      deps.notify(notice, deps.open);
    } catch {
      // O lembrete nunca derruba o app: tenta de novo no próximo ciclo.
    } finally {
      running = false;
    }
  }

  return {
    tick,
    /** Confere a cada minuto, o que também cobre a volta do computador do modo de suspensão. */
    start() {
      const timer = setInterval(() => void tick(), 60_000);
      return () => clearInterval(timer);
    },
  };
}
