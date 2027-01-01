import { randomBytes } from "node:crypto";
import { chmod, copyFile, lstat, mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { addDays, backupIdSchema, toLocalDate } from "@tino/core";
import type { Backup, BackupError } from "@tino/core";
import { z } from "zod";
import { renameWithRetry, retryBusy, writeFileAtomic } from "../fs/atomic-write.ts";
import { exclusive } from "../fs/exclusive.ts";
import { TEMP_MARK, relativeToRoot } from "../fs/paths.ts";
import { resolveVaultRoot, vaultPathInfo } from "../fs/vault-path.ts";

const KEEP_DAILY = 7;
const KEEP_WEEKLY = 4;
/** As de antes de restaurar guardam o trabalho do dia: por estes dias nenhuma sai; depois ficam as 5 mais recentes. */
const KEEP_PRE_RESTORE_DAYS = 7;
const KEEP_OLD_PRE_RESTORE = 5;
const PRE_RESTORE = "antes-de-restaurar-";
const STAGING = /^\.tmp-[0-9a-f]{12}$/;
/** Um temporário mais novo que isto pode ser de outra instância que ainda está copiando. */
const STALE_STAGING_MS = 86_400_000;
const FLUSH_BATCH = 16;

/** Existe na pasta das cópias enquanto uma restauração não termina. */
const MARKER = "restauracao.json";
const markerSchema = z.strictObject({
  copy: backupIdSchema,
  before: backupIdSchema.nullable(),
  /** Fim do nome dos temporários desta restauração; é o que prova que são dela. */
  token: z.string().regex(/^[0-9a-f]{12}$/),
  /** A pessoa já foi avisada da falha e pode ter estudado depois: só ela decide restaurar de novo. */
  failed: z.boolean(),
});
type Marker = z.infer<typeof markerSchema>;

type Copy = Backup & { bytes: number };

/** `file` é relativo aos estudos; `partial` diz se algum arquivo já tinha sido trocado. Qualquer outro erro: nada mudou. */
export class RestoreError extends Error {
  readonly file: string;
  readonly partial: boolean;

  constructor(file: string, partial: boolean, cause: unknown) {
    super(`"${file}": ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.file = file;
    this.partial = partial;
  }
}

const errorCode = (error: unknown) => (error as NodeJS.ErrnoException).code;

/** Arquivos comuns de uma pasta, relativos a ela. Links, junções, `.git` e, sem outro `wanted`, temporários de gravação ficam de fora. */
async function filesIn(folder: string, wanted = (name: string) => !name.includes(TEMP_MARK), local = ""): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(join(folder, local), { withFileTypes: true });
  } catch (error) {
    if (errorCode(error) === "ENOENT") return [];
    throw error;
  }
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name === ".git") continue;
    const path = join(local, entry.name);
    if (entry.isDirectory()) files.push(...(await filesIn(folder, wanted, path)));
    else if (entry.isFile() && wanted(entry.name)) files.push(path);
  }
  return files;
}

/** Sem isto, uma queda de energia logo após o rename deixaria uma cópia com o nome certo e arquivos vazios. */
async function flush(file: string): Promise<void> {
  const handle = await open(file, "r+");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

function weekOf(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return addDays(date, -((new Date(year, month - 1, day).getDay() + 6) % 7));
}

/** Cópias da pasta de estudos em `dir`, fora dela. Quem chama põe `ensureDaily`, `restore` e `finishInterrupted` na fila de gravações. */
export function createBackups(options: { root: string; dir: string; now: () => Date; log: (message: string) => void }) {
  const { now, log } = options;
  const root = resolveVaultRoot(options.root);
  const dir = resolve(options.dir);
  let lastError: BackupError | null = null;
  let interrupted = false;

  /** Cópias completas, da mais nova para a mais antiga. Só pastas de verdade com o nome que o backup cria. */
  async function copies(): Promise<Copy[]> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (errorCode(error) === "ENOENT") return [];
      throw error;
    }
    const found: Copy[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || !backupIdSchema.safeParse(entry.name).success) continue;
      const pre = entry.name.startsWith(PRE_RESTORE);
      const stamp = pre ? entry.name.slice(PRE_RESTORE.length) : entry.name;
      const files = await filesIn(join(dir, entry.name));
      let bytes = 0;
      for (const file of files) bytes += (await lstat(join(dir, entry.name, file))).size;
      found.push({
        id: entry.name,
        kind: pre ? "pre_restore" : "daily",
        date: stamp.slice(0, 10),
        time: pre ? `${stamp.slice(11, 13)}:${stamp.slice(13, 15)}` : null,
        files: files.length,
        bytes,
      });
    }
    const order = (copy: Copy) => copy.id.replace(PRE_RESTORE, "");
    return found.sort((a, b) => (order(a) < order(b) ? 1 : -1));
  }

  /** Monta numa pasta temporária, confere e só então renomeia. Pasta vazia não vira cópia. */
  async function create(id: string): Promise<boolean> {
    // Caminho real: um atalho que leve para dentro dos estudos também é recusado.
    if (`${resolveVaultRoot(dir)}${sep}`.toLowerCase().startsWith(`${root}${sep}`.toLowerCase())) {
      throw new Error("A pasta de backups precisa ficar fora dos estudos.");
    }
    const files = await filesIn(root);
    if (files.length === 0) return false;
    await mkdir(dir, { recursive: true });
    for (const name of await readdir(dir)) {
      if (!STAGING.test(name)) continue;
      const info = await lstat(join(dir, name)).catch(() => null);
      if (info && Date.now() - info.mtimeMs > STALE_STAGING_MS) await rm(join(dir, name), { recursive: true, force: true });
    }
    const staging = join(dir, `.tmp-${randomBytes(6).toString("hex")}`);
    try {
      const expected = new Map<string, number>();
      for (const file of files) {
        const source = await lstat(join(root, file));
        const target = join(staging, file);
        await mkdir(dirname(target), { recursive: true });
        await copyFile(join(root, file), target);
        expected.set(file, source.size);
        // `copyFile` leva junto o "somente leitura", que impediria o fsync.
        await chmod(target, source.mode | 0o200);
      }
      // Em lotes: um fsync por vez multiplicaria o tempo da cópia.
      for (let start = 0; start < files.length; start += FLUSH_BATCH) {
        await Promise.all(files.slice(start, start + FLUSH_BATCH).map((file) => retryBusy(() => flush(join(staging, file)))));
      }
      for (const [file, size] of expected) {
        const copied = await lstat(join(staging, file)).catch(() => null);
        if (copied?.size !== size) throw new Error(`a cópia de "${file}" saiu incompleta.`);
      }
      await retryBusy(() => rename(staging, join(dir, id)));
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
    return true;
  }

  async function readMarker(): Promise<Marker | "unreadable" | null> {
    let text;
    try {
      text = await readFile(join(dir, MARKER), "utf8");
    } catch (error) {
      if (errorCode(error) === "ENOENT") return null;
      throw error;
    }
    try {
      return markerSchema.parse(JSON.parse(text));
    } catch {
      return "unreadable";
    }
  }

  const writeMarker = (marker: Marker) => {
    const folder = resolveVaultRoot(dir);
    return writeFileAtomic(folder, join(folder, MARKER), JSON.stringify(marker));
  };

  /** Último passo da restauração: se o marcador não sair, ela não terminou, embora os arquivos já tenham voltado. */
  const clearMarker = () => retryBusy(() => rm(join(dir, MARKER), { force: true })).catch((error: unknown) => {
    throw new RestoreError(MARKER, true, error);
  });

  /** Nunca apaga cópia que uma restauração pendente cita. */
  async function remove(list: Copy[]): Promise<void> {
    const marker = await readMarker();
    if (marker === "unreadable") return;
    const cited = [marker?.copy, marker?.before];
    for (const copy of list.filter((item) => !cited.includes(item.id))) await rm(join(dir, copy.id), { recursive: true, force: true });
  }

  async function rotate(): Promise<void> {
    const all = await copies();
    // Cópias com data no futuro são de quando o relógio esteve adiantado: não ocupam o lugar das de agora nem saem.
    const today = toLocalDate(now());
    const daily = all.filter((copy) => copy.kind === "daily" && copy.date <= today);
    const kept = daily.slice(0, KEEP_DAILY);
    const weeks = new Set(kept.map((copy) => weekOf(copy.date)));
    const limit = weeks.size + KEEP_WEEKLY;
    for (const copy of daily.slice(KEEP_DAILY)) {
      if (weeks.size === limit || weeks.has(weekOf(copy.date))) continue;
      weeks.add(weekOf(copy.date));
      kept.push(copy);
    }
    // Estudos que encolheram para menos da metade podem ser um estrago: aí só as cópias também pequenas saem.
    const files = Math.max(...all.map((copy) => copy.files));
    const bytes = Math.max(...all.map((copy) => copy.bytes));
    const shrunk = (copy: Copy) => copy.files * 2 < files || copy.bytes * 2 < bytes;
    const newestShrunk = daily[0] !== undefined && shrunk(daily[0]);
    await remove(daily.filter((copy) => !kept.includes(copy) && (!newestShrunk || shrunk(copy))));
  }

  /** O que a cópia mudaria nos estudos. Lança antes de qualquer troca se um destino não aceita gravação. */
  async function changedFiles(source: string): Promise<string[]> {
    const changed: string[] = [];
    for (const file of await filesIn(source)) {
      const target = join(root, file);
      const content = await readFile(join(source, file));
      try {
        if (vaultPathInfo(root, target, "file")) {
          if (content.equals(await readFile(target))) continue;
          await retryBusy(async () => (await open(target, "r+")).close());
        }
      } catch (error) {
        throw new RestoreError(relativeToRoot(root, target), false, error);
      }
      changed.push(file);
    }
    return changed;
  }

  /** Grava tudo em temporários antes de trocar o primeiro arquivo. Arquivo que não está na cópia fica onde está. */
  async function writeBack(source: string, files: string[], token: string): Promise<void> {
    const temp = (file: string) => `${join(root, file)}${TEMP_MARK}${token}`;
    let current = "";
    let swapped = false;
    try {
      for (const file of files) {
        current = file;
        const content = await readFile(join(source, file));
        await mkdir(dirname(join(root, file)), { recursive: true });
        // Gravação nova, não `copyFile`: o mtime antigo da cópia enganaria o índice.
        const handle = await open(temp(file), "wx");
        try {
          await handle.writeFile(content);
          await handle.sync();
        } finally {
          await handle.close();
        }
      }
      for (const file of files) {
        current = file;
        await renameWithRetry(root, temp(file), join(root, file));
        swapped = true;
      }
    } catch (error) {
      throw new RestoreError(relativeToRoot(root, join(root, current)), swapped, error);
    } finally {
      // O que sobrar aqui é limpo pelo token na próxima restauração; não pode esconder o erro de verdade.
      for (const file of files) await rm(temp(file), { force: true }).catch(() => {});
    }
  }

  /** Cria a cópia de hoje se ainda não há. Nunca lança: a falha vai para o log e para `error()`. */
  async function ensureDaily(): Promise<void> {
    try {
      const today = toLocalDate(now());
      if (!(await copies()).some((copy) => copy.id === today) && (await create(today))) await rotate();
      lastError = null;
    } catch (error) {
      const code = errorCode(error);
      lastError = code === "ENOSPC" ? "disk_full" : code === "EPERM" || code === "EACCES" || code === "EBUSY" ? "blocked" : "unknown";
      log(`cópia diária falhou: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function prunePreRestore(keep: string): Promise<void> {
    const limit = addDays(toLocalDate(now()), -KEEP_PRE_RESTORE_DAYS);
    const all = await copies();
    // Só a data não basta: um relógio adiantado envelheceria tudo de uma vez. As cópias diárias feitas depois confirmam os dias.
    const daysAfter = (date: string) => all.filter((copy) => copy.kind === "daily" && copy.date > date).length;
    const old = all.filter((copy) => copy.kind === "pre_restore" && copy.date < limit && daysAfter(copy.date) >= KEEP_PRE_RESTORE_DAYS);
    await remove(old.slice(KEEP_OLD_PRE_RESTORE).filter((copy) => copy.id !== keep));
  }

  /** Guarda o estado atual e só então repõe os arquivos da cópia; `false` quando ela não existe. */
  async function restore(id: string): Promise<boolean> {
    const found = await readMarker();
    const previous = found === "unreadable" ? null : found;
    if (previous) {
      const leftovers = await filesIn(root, (name) => name.endsWith(`${TEMP_MARK}${previous.token}`));
      for (const file of leftovers) await rm(join(root, file), { force: true });
    }
    const taken = new Set((await copies()).map((copy) => copy.id));
    if (!taken.has(id)) return false;
    const files = await changedFiles(join(dir, id));
    if (files.length > 0) {
      const moment = new Date(now());
      const preId = () => {
        const time = [moment.getHours(), moment.getMinutes(), moment.getSeconds()].map((part) => String(part).padStart(2, "0")).join("");
        return `${PRE_RESTORE}${toLocalDate(moment)}-${time}-${String(moment.getMilliseconds()).padStart(3, "0")}`;
      };
      while (taken.has(preId())) moment.setMilliseconds(moment.getMilliseconds() + 1);
      const before = (await create(preId())) ? preId() : null;
      const marker = { copy: id, before, token: randomBytes(6).toString("hex"), failed: false };
      await writeMarker(marker);
      try {
        await writeBack(join(dir, id), files, marker.token);
        await clearMarker();
      } catch (error) {
        const partial = error instanceof RestoreError && error.partial;
        if (partial) interrupted = true;
        // Sem troca nenhuma, os estudos estão como antes: volta a valer o que já estava pendente, se algo estava.
        // Não pode esconder o erro de verdade, que diz à pessoa que os estudos mudaram.
        if (partial) await writeMarker({ ...marker, failed: true }).catch((reason: unknown) => log(`marcador da restauração: ${String(reason)}`));
        else if (previous) await writeMarker({ ...previous, failed: true });
        else await rm(join(dir, MARKER), { force: true });
        throw error;
      }
    } else {
      await clearMarker();
    }
    interrupted = false;
    await prunePreRestore(id).catch((error: unknown) => log(`limpeza das cópias falhou: ${error instanceof Error ? error.message : String(error)}`));
    return true;
  }

  /**
   * Na abertura, antes de qualquer outro uso dos estudos: conclui a restauração que um encerramento cortou. Como toda
   * restauração, guarda antes o estado atual. Nunca lança, e uma tentativa que falha não se repete sozinha.
   */
  async function finishInterrupted(): Promise<void> {
    try {
      const marker = await readMarker();
      if (marker === null) return;
      interrupted = true;
      if (marker === "unreadable" || marker.failed) return;
      try {
        if (!(await restore(marker.copy))) throw new Error(`a cópia ${marker.copy} não existe mais`);
        log(`restauração da cópia ${marker.copy} concluída na abertura`);
      } catch (error) {
        log(`restauração interrompida não pôde ser concluída: ${error instanceof Error ? error.message : String(error)}`);
        const current = await readMarker();
        if (current !== null && current !== "unreadable" && !current.failed) await writeMarker({ ...current, failed: true });
      }
    } catch (error) {
      interrupted = true;
      log(`marcador da restauração: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return {
    async list(): Promise<Backup[]> {
      return (await copies()).map(({ bytes: _bytes, ...backup }) => backup);
    },

    error: () => lastError,

    ensureDaily: () => exclusive(ensureDaily),
    restore: (id: string) => exclusive(() => restore(id)),
    finishInterrupted: () => exclusive(finishInterrupted),

    /** Há uma restauração pela metade que só a pessoa pode resolver, restaurando uma cópia. */
    interrupted: () => interrupted,
  };
}
