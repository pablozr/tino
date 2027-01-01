import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { backupsResponseSchema } from "@tino/core/backup/backup.schema.ts";
import type { Backup } from "@tino/core";
import { useId, useRef, useState } from "react";
import { getJson, postJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { locales, useLanguage, useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { settingsMessages } from "./messages.ts";
import styles from "./SettingsScreen.module.css";

/** Cópias diárias dos estudos, com confirmação antes de restaurar. */
export function BackupsSection() {
  const text = useMessages(settingsMessages).backups;
  const locale = locales[useLanguage()];
  const id = useId();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.backups, queryFn: () => getJson("/api/backups", backupsResponseSchema) });
  const [chosen, setChosen] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const restore = useMutation({
    mutationFn: (backupId: string) => postJson(`/api/backups/${backupId}/restore`, {}),
    // Mesmo quando falha no meio, parte dos arquivos pode ter mudado.
    onSettled: () => queryClient.invalidateQueries(),
  });

  const when = (backup: Backup) => {
    const date = new Date(`${backup.date}T12:00:00`).toLocaleDateString(locale);
    return backup.time ? `${date}, ${backup.time}` : date;
  };
  /** Duas cópias podem mostrar a mesma hora; esta é a dos estudos inteiros, de antes da restauração que parou. */
  const isMarked = (backup: Backup) => backup.id === query.data?.pendingBefore;
  const close = () => {
    setChosen(null);
    opener.current?.focus();
  };

  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>{text.title}</h2>
      <p className={styles.lead}>{text.lead}</p>
      {query.data?.error && <p role="alert" className={styles.lead}>{text.failed[query.data.error]}</p>}
      {query.isError && <p role="alert" className={styles.lead}>{text.loadError}</p>}
      {query.data?.backups.length === 0 && <p className={styles.note}>{text.empty}</p>}
      <div role="status" className={styles.updateResult}>
        {restore.isPending ? text.restoring : restore.isSuccess ? text.done : null}
      </div>
      {restore.isError && <p role="alert" className={styles.lead}>{restore.error.message}</p>}
      <ul className={styles.cards}>
        {query.data?.backups.map((backup) => (
          <li key={backup.id} className={styles.card}>
            <div className={styles.cardHead}>
              <p className={styles.cardName}>
                {when(backup)}
                {backup.kind === "pre_restore" && (
                  <span className={styles.badge} data-tone={isMarked(backup) ? "ok" : undefined}>{isMarked(backup) ? text.beforeStopped : text.beforeRestore}</span>
                )}
              </p>
              <Button
                variant="outline"
                aria-label={text.restoreOf(isMarked(backup) ? `${when(backup)} (${text.beforeStopped})` : when(backup))}
                aria-disabled={restore.isPending}
                onClick={(event) => {
                  if (restore.isPending) return;
                  opener.current = event.currentTarget;
                  setChosen(backup.id);
                }}
              >
                {text.restore}
              </Button>
            </div>
            {chosen === backup.id && (
              <>
                <p className={styles.note}>{text.confirm}</p>
                <div className={styles.actions}>
                  <Button variant="outline" autoFocus onClick={close}>{text.cancel}</Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      close();
                      restore.mutate(backup.id);
                    }}
                  >
                    {text.confirmButton}
                  </Button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
