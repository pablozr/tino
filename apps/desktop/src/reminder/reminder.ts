import type { createReminderPreference } from "../config/reminder-preference";
import { reminderMessages } from "./messages";
import { localDay, shouldRemind } from "./should-remind";
import type { readStudyState } from "./study-state";

type ReminderPreference = ReturnType<ReturnType<typeof createReminderPreference>["read"]>;
type StudyState = NonNullable<Awaited<ReturnType<typeof readStudyState>>>;

export function createReminder(deps: {
  preference: { read: () => ReminderPreference; markNotified: (day: string) => void };
  study: () => Promise<StudyState | null>;
  language: () => keyof typeof reminderMessages;
  notify: (notice: { title: string; content: string }, onClick: () => void) => void;
  open: () => void;
  now: () => Date;
}) {
  let running = false;
  // Também em memória: sem conseguir gravar, o aviso não repete a cada minuto.
  let notified: string | null = null;

  function due(state: Pick<StudyState, "pending" | "studiedToday">): boolean {
    const preference = deps.preference.read();
    const now = deps.now();
    const lastNotified = notified === localDay(now) ? notified : preference.lastNotified;
    return shouldRemind({ ...preference, ...state, lastNotified, now });
  }

  async function tick(): Promise<void> {
    if (running) return;
    running = true;
    try {
      // Antes de consultar o servidor: ligado, no horário e ainda sem aviso hoje.
      if (!due({ pending: 1, studiedToday: false })) return;
      const state = await deps.study();
      // A preferência é relida: pode ter mudado durante a consulta.
      if (!state || !due(state)) return;
      notified = localDay(deps.now());
      try {
        deps.preference.markNotified(notified);
      } catch {
        // Sem gravar, reabrir o app pode repetir o aviso; a memória cobre esta execução.
      }
      const text = reminderMessages[deps.language()];
      deps.notify({ title: text.title, content: text.body(state.pending, state.minutes) }, deps.open);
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
