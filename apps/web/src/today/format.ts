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

export function sessionCount(count: number): string {
  return `${count} ${count === 1 ? "sessão" : "sessões"}`;
}

// Sem nada pendente, o texto depende de o aluno já ter um curso: "nenhuma aula escrita" só vale sem curso.
export function emptyMessage(needsInterview: boolean, hasCourse: boolean): string {
  if (needsInterview) return "O orientador ainda não te conhece.";
  if (hasCourse) return "Nada pendente hoje. Peça a próxima aula ao orientador.";
  return "Nenhuma aula escrita ainda. Diga ao orientador o que quer estudar.";
}
