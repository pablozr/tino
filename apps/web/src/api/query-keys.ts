import type { QueryKey } from "@tanstack/react-query";
import type { VaultTopic } from "@tino/core";

export const queryKeys = {
  overview: ["overview"],
  today: ["today"],
  lesson: ["lesson"],
  board: ["board"],
  preparation: ["preparation"],
  directions: ["directions"],
  routine: ["routine"],
  conversation: ["conversation"],
  reviewAssessments: ["reviewAssessments"],
  trail: ["trail"],
  evidence: ["evidence"],
  mistakes: ["mistakes"],
  calibration: ["calibration"],
  engines: ["engines"],
  engineUpdates: ["engine-updates"],
  enginePreference: ["enginePreference"],
  language: ["language"],
  backups: ["backups"],
};

// Chaves a invalidar quando o vault avisa que um assunto mudou. `lesson` é prefixo das chaves por aula.
export const topicKeys: Record<VaultTopic, string[][]> = {
  today: [queryKeys.today, queryKeys.overview],
  sessions: [queryKeys.today],
  courses: [
    queryKeys.overview,
    queryKeys.today,
    queryKeys.lesson,
    queryKeys.board,
    queryKeys.trail,
    queryKeys.evidence,
    queryKeys.mistakes,
    queryKeys.calibration,
    queryKeys.directions,
  ],
  progress: [queryKeys.overview, queryKeys.today, queryKeys.lesson, queryKeys.board, queryKeys.trail, queryKeys.evidence],
  profile: [queryKeys.overview, queryKeys.today, queryKeys.board, queryKeys.directions],
  plan: [queryKeys.today, queryKeys.directions],
  routine: [queryKeys.overview, queryKeys.today, queryKeys.routine, queryKeys.directions],
  directions: [queryKeys.directions, queryKeys.today],
  conversation: [queryKeys.conversation, queryKeys.overview, queryKeys.today],
  discoveries: [],
  assessments: [
    queryKeys.overview,
    queryKeys.today,
    queryKeys.lesson,
    queryKeys.reviewAssessments,
    queryKeys.trail,
    queryKeys.evidence,
    queryKeys.mistakes,
    queryKeys.calibration,
  ],
  reviews: [queryKeys.today, queryKeys.reviewAssessments, queryKeys.evidence],
  saved: [queryKeys.board, queryKeys.overview],
  steps: [queryKeys.lesson, queryKeys.today, queryKeys.directions, queryKeys.evidence],
};

export function keysForTopics(topics: readonly VaultTopic[]): QueryKey[] {
  const byKey = new Map<string, QueryKey>();
  for (const topic of topics) {
    for (const key of topicKeys[topic]) byKey.set(JSON.stringify(key), key);
  }
  return [...byKey.values()];
}
