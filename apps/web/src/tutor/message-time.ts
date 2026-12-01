const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const pad = (n: number) => String(n).padStart(2, "0");

/** "21:14", "ontem, 21:14" ou "28 nov, 21:14", no horário local. */
export function formatMessageTime(iso: string, now: Date): string {
  const at = new Date(iso);
  const clock = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()) / 86_400_000);
  if (days === 0) return clock;
  if (days === 1) return `ontem, ${clock}`;
  return `${at.getDate()} ${months[at.getMonth()]}, ${clock}`;
}
