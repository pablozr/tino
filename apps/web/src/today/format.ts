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
  return `Sessão de ${totalMinutes} ${totalMinutes === 1 ? "minuto" : "minutos"}`;
}

// Dia sem aula nova: diz isso com todas as letras e quanto a revisão pede.
export function reviewOnlySummary(cards: number, minutes: number): string {
  const cardText = `${cards} ${cards === 1 ? "cartão" : "cartões"}`;
  const minuteText = `${minutes} ${minutes === 1 ? "minuto" : "minutos"}`;
  return `Nenhuma aula nova hoje. Revise ${cardText} em ${minuteText} para firmar o que já estudou.`;
}

// "AAAA-MM-DD" no fuso local, igual ao servidor (ambos rodam na mesma máquina).
function localDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

// Hoje, amanhã ou o dia por extenso ("quinta, 17 de dezembro"), com a quantidade de cartões que vencem até lá.
export function nextReviewText(next: { date: string; cards: number }, now: Date): string {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const [y = 1970, m = 1, d = 1] = next.date.split("-").map(Number);
  const long = formatLongDate(new Date(y, m - 1, d));
  const day = next.date <= localDate(now) ? "hoje" : next.date === localDate(tomorrow) ? "amanhã" : long.charAt(0).toLowerCase() + long.slice(1);
  return `Próxima revisão: ${day}, com ${next.cards} ${next.cards === 1 ? "cartão" : "cartões"}.`;
}

export function sessionCount(count: number): string {
  return `${count} ${count === 1 ? "sessão" : "sessões"}`;
}

// Sem nada pendente, o texto depende de o aluno já ter um curso: "nenhuma aula escrita" só vale sem curso.
export function emptyMessage(needsInterview: boolean, hasCourse: boolean): string {
  if (needsInterview) return "O orientador ainda não te conhece. Seu primeiro estudo nasce na conversa: conte o assunto e quanto tempo por dia você tem para estudar.";
  if (hasCourse) return "Nada pendente hoje. Peça a próxima aula ao orientador.";
  return "Nenhuma aula escrita ainda. Diga ao orientador o que quer estudar.";
}
