const two = (value: number) => String(value).padStart(2, "0");

export function localDay(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Um aviso por dia local, do horário escolhido em diante, se há o que rever e o aluno ainda não estudou. */
export function shouldRemind(input: { enabled: boolean; time: string; now: Date; lastNotified: string | null; pending: number; studiedToday: boolean }): boolean {
  return input.enabled
    && input.pending > 0
    && !input.studiedToday
    && input.lastNotified !== localDay(input.now)
    && `${two(input.now.getHours())}:${two(input.now.getMinutes())}` >= input.time;
}
