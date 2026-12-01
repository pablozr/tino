/** "Pensou por 4 s · leu 2 arquivos · 1 ação", sem os zeros. */
export function activitySummary(activity: { ms: number; steps: { kind: string }[] }): string {
  const seconds = Math.round(activity.ms / 1000);
  const parts = [seconds < 1 ? "Pensou por menos de 1 s" : `Pensou por ${seconds} s`];
  const reads = activity.steps.filter((step) => step.kind === "read").length;
  const actions = activity.steps.length - reads;
  if (reads > 0) parts.push(`leu ${reads} ${reads === 1 ? "arquivo" : "arquivos"}`);
  if (actions > 0) parts.push(`${actions} ${actions === 1 ? "ação" : "ações"}`);
  return parts.join(" · ");
}

/** "1,2 s" para a duração de um passo. */
export function stepDuration(ms: number): string {
  return `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
}
