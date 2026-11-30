export type SessionDaySummary = {
  date: string;
  source: "agent" | "fallback";
  itemsTotal: number;
  itemsDone: number;
  minutesPlanned: number;
  minutesDone: number;
};

/** Sessões resumidas por dia, em ordem crescente de data. */
export type StudyHistory = { sessions: SessionDaySummary[] };
