import type { CloseTrialRequest, LanguagePreference, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { serverMessagesFor } from "../messages.ts";
import { directionRevision } from "./direction-view.ts";

/** Grava como o teste terminou, só se o rumo ainda for o que a pessoa viu. Decidir de novo troca a resposta. */
export async function closeTrial(
  { vault, now, serialize, language }: { vault: VaultPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference },
  { name, revision, outcome }: CloseTrialRequest & { name: string },
): Promise<void> {
  const t = await serverMessagesFor(language);
  await serialize(async () => {
    const record = (await vault.listDirections()).find((item) => item.name === name);
    if (!record?.chosen) throw new HttpError(404, "not_found", t.directionNotFound);
    const saved = directionRevision(record) === revision && (await vault.chooseDirection(name, { ...record.chosen, closed: { at: now().toISOString(), outcome } }));
    if (!saved) throw new HttpError(409, "conflict", t.directionChanged);
  });
}
