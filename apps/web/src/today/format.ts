// "Segunda, 30 de novembro": o dia da semana sem "-feira" e com inicial maiúscula.
export function formatLongDate(date: Date): string {
  const text = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" })
    .format(date)
    .replace("-feira", "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatMinutes(minutes: number): string {
  return `${minutes} min`;
}

export function sessionTitle(totalMinutes: number): string {
  return `Sessão de ${totalMinutes} minutos`;
}
