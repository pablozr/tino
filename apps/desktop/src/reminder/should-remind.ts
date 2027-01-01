const two = (value: number) => String(value).padStart(2, "0");

export function localDay(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** A rotina com dias manda na hora do aviso: `null` em dia livre ou sem horário. Sem ela, vale a hora da preferência. */
export function reminderTime(days: { weekday: number; time: string | null }[], preferred: string, now: Date): string | null {
  if (days.length === 0) return preferred;
  return days.find((day) => day.weekday === now.getDay())?.time ?? null;
}

/** Um aviso por dia local, do horário escolhido em diante, se há o que estudar e o aluno ainda não estudou. */
export function shouldRemind(input: { enabled: boolean; time: string; now: Date; lastNotified: string | null; waiting: boolean; studiedToday: boolean }): boolean {
  return input.enabled
    && input.waiting
    && !input.studiedToday
    && input.lastNotified !== localDay(input.now)
    && `${two(input.now.getHours())}:${two(input.now.getMinutes())}` >= input.time;
}
