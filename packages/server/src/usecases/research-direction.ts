import { localizeAgentError } from "@tino/agent";
import { toLocalDate } from "@tino/core";
import type { LanguagePreference, ResearchDirectionRequest, TutorPort, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { currentLanguage, serverMessages } from "../messages.ts";
import { directionRevision } from "./direction-view.ts";

/** Pesquisa fora da fila, que leva minutos, e grava só o resultado inteiro. Falha e cancelamento não deixam nada. */
export async function researchDirection(
  deps: { vault: VaultPort; tutor: TutorPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference },
  { brief, review }: ResearchDirectionRequest,
  signal: AbortSignal,
): Promise<void> {
  const { vault, tutor, now, serialize } = deps;
  const language = await currentLanguage(deps.language);
  const previous = review ? ((await vault.listDirections()).find(({ name }) => name === review.name) ?? null) : null;
  // Só sai do computador o que a pessoa conferiu.
  if (review && (!previous || directionRevision(previous) !== review.revision)) throw new HttpError(409, "conflict", serverMessages[language].reviewedDirectionChanged);
  const found = await tutor.researchDirection({ brief, previous, signal });
  if (!found.ok) throw new HttpError(502, "upstream_failed", localizeAgentError(found.error.message, language));
  await serialize(async () => {
    if (signal.aborted) return;
    const at = now();
    await vault.addDirection({ version: 1, date: toLocalDate(at), researchedAt: at.toISOString(), brief, ...found.value, previous: previous?.name ?? null, chosen: null });
  });
}
