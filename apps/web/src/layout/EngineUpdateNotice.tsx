import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { EngineUpdatesResponse } from "@tino/core";
import { engineUpdatesResponseSchema } from "@tino/core/api/response.schema.ts";
import { useState } from "react";
import { getJson, postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { layoutMessages } from "./messages.ts";
import styles from "./UpdateNotice.module.css";

type EngineUpdate = EngineUpdatesResponse["updates"][number];
const CHECK_INTERVAL_MS = 30 * 60_000;
const names: Record<EngineUpdate["engineId"], string> = { claude: "Claude Code", codex: "Codex" };

/** Pop-up de versão nova do Claude Code e do Codex. O clique roda o `update` da própria CLI pelo servidor. */
export function EngineUpdateNotice() {
  const { data } = useQuery({
    queryKey: queryKeys.engineUpdates,
    queryFn: () => getJson("/api/engines/updates", engineUpdatesResponseSchema),
    refetchInterval: CHECK_INTERVAL_MS,
    refetchIntervalInBackground: true,
  });
  const text = useMessages(layoutMessages).update;
  const [done, setDone] = useState<EngineUpdate["engineId"]>();
  return (
    <div role="status" className={styles.region}>
      {data?.updates.map((update) => (
        <EngineCard key={`${update.engineId} ${update.latest}`} update={update} onDone={() => setDone(update.engineId)} />
      ))}
      {done ? (
        <div className={styles.notice}>
          <p className={styles.title}>{text.engineDone(names[done])}</p>
          <div className={styles.actions}><Button onClick={() => setDone(undefined)}>OK</Button></div>
        </div>
      ) : null}
    </div>
  );
}

function EngineCard({ update, onDone }: { update: EngineUpdate; onDone: () => void }) {
  const text = useMessages(layoutMessages).update;
  const queryClient = useQueryClient();
  const [dismissed, setDismissed] = useState(false);
  const { mutate, isPending, isError } = useMutation({
    mutationFn: () => postForJson("/api/engines/updates", { engineId: update.engineId }, engineUpdatesResponseSchema),
    onSuccess: (body) => {
      onDone();
      queryClient.setQueryData(queryKeys.engineUpdates, body);
      return queryClient.invalidateQueries({ queryKey: queryKeys.engines });
    },
  });
  if (dismissed) return null;
  return (
    <div className={styles.notice}>
      <p className={styles.title}>{text.engineTitle(names[update.engineId])}</p>
      <p className={styles.text}>{isError ? text.engineFailed : text.engineBody(update.installed, update.latest)}</p>
      <div className={styles.actions}>
        <Button variant="primary" aria-disabled={isPending} onClick={() => { if (!isPending) mutate(); }}>
          {isPending ? text.updating : text.now}
        </Button>
        <Button aria-disabled={isPending} onClick={() => { if (!isPending) setDismissed(true); }}>{text.later}</Button>
      </div>
    </div>
  );
}
