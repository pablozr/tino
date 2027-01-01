import { z } from "zod";

/**
 * Nome da pasta de uma cópia: a diária é o dia local; a feita antes de restaurar leva também a hora. `-adiantada-N` é a
 * diária achada com data no futuro, de quando o relógio estava errado.
 */
export const backupIdSchema = z.string().regex(/^(\d{4}-\d{2}-\d{2}(-adiantada-\d+)?|antes-de-restaurar-\d{4}-\d{2}-\d{2}-\d{6}-\d{3})$/);

export const backupSchema = z.strictObject({
  id: backupIdSchema,
  kind: z.enum(["daily", "pre_restore"]),
  date: z.string(),
  /** Hora local HH:MM, só nas cópias feitas antes de restaurar. */
  time: z.string().nullable(),
  files: z.number().int().min(0),
});

export const backupErrorSchema = z.enum(["disk_full", "blocked", "unknown"]);

/**
 * Resposta de GET /api/backups; `error` é a última cópia diária que falhou e `pendingBefore`, a cópia com os estudos como
 * estavam antes de uma restauração que não terminou.
 */
export const backupsResponseSchema = z.strictObject({
  backups: z.array(backupSchema),
  error: backupErrorSchema.nullable(),
  pendingBefore: backupIdSchema.nullable(),
});

export type Backup = z.infer<typeof backupSchema>;
export type BackupError = z.infer<typeof backupErrorSchema>;
export type BackupsResponse = z.infer<typeof backupsResponseSchema>;
