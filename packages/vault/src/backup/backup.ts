import { randomBytes } from "node:crypto";
import { chmod, copyFile, lstat, mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { addDays, backupIdSchema, toLocalDate } from "@tino/core";
import type { Backup, BackupError } from "@tino/core";
import { z } from "zod";
import { renameWithRetry, retryBusy, writeFileAtomic } from "../fs/atomic-write.ts";
import { exclusive } from "../fs/exclusive.ts";
import { TEMP_MARK, relativeToRoot } from "../fs/paths.ts";
import { VaultPathError, resolveVaultRoot, vaultPathInfo } from "../fs/vault-path.ts";

const KEEP_DAILY = 7;
const KEEP_WEEKLY = 4;
/** As de antes de restaurar guardam o trabalho do dia: por estes dias nenhuma sai; depois ficam as 5 mais recentes. */
const KEEP_PRE_RESTORE_DAYS = 7;
const KEEP_OLD_PRE_RESTORE = 5;
const PRE_RESTORE = "antes-de-restaurar-";
const AHEAD = "-adiantada-";
const STAGING = /^\.tmp-[0-9a-f]{12}$/;
/** Um temporário mais novo que isto pode ser de outra instância que ainda está copiando. */
const STALE_STAGING_MS = 86_400_000;
const FLUSH_BATCH = 16;

/** Existe na pasta das cópias enquanto uma restauração não termina. */
const MARKER = "restauracao.json";
const markerSchema = z.strictObject({
  copy: backupIdSchema,
  /** Como os estudos estavam antes da primeira tentativa; `null` se estavam vazios ou se não dá mais para saber. */
  before: backupIdSchema.nullable(),
  /** Fim do nome dos temporários desta restauração; é o que prova que são dela. */
  token: z.string().regex(/^[0-9a-f]{12}$/),
  /** Não se conclui sozinha: a pessoa já foi avisada e pode ter estudado depois, ou a tentativa da abertura já começou. */
  failed: z.boolean(),
});
type Marker = z.infer<typeof markerSchema>;

type Copy = Backup & { bytes: number };
type RestoreFailure = "disk_full" | "link" | "blocked" | "unknown";

const stagingName = () => `.tmp-${randomBytes(6).toString("hex")}`;
const errorCode = (error: unknown) => (error as NodeJS.ErrnoException).code;
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

function failureReason(error: unknown): RestoreFailure {
  if (error instanceof VaultPathError) return "link";
  const code = errorCode(error);
  if (code === "ENOSPC") return "disk_full";
  return code === "EPERM" || code === "EACCES" || code === "EBUSY" ? "blocked" : "unknown";
}

/** `file` é relativo aos estudos; `partial` diz se algum arquivo já tinha sido trocado. Qualquer outro erro: nada mudou. */
export class RestoreError extends Error {
  readonly file: string;
  readonly partial: boolean;
  /** `link`: há um link, ou algo que não é arquivo comum, no caminho. */
  readonly reason: RestoreFailure;

  constructor(file: string, partial: boolean, cause: unknown) {
    super(`"${file}": ${errorText(cause)}`, { cause });
    this.file = file;
    this.partial = partial;
    this.reason = failureReason(cause);
  }
}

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
  /** A restauração que não terminou. Fica também na memória, para o caso de o marcador se perder. */
  let pending: Pick<Marker, "before"> | null = null;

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
      if (info && Date.now() - info.mtimeMs > STALE_STAGING_MS) await attempt("sobra de cópia", rm(join(dir, name), { recursive: true, force: true }));
    }
    const staging = join(dir, stagingName());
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
    return writeFileAtomic(folder, join(folder, MARKER), markerText(marker));
  };

  const markerText = (marker: Marker) => JSON.stringify(marker);

  /**
   * Anota que a restauração não se conclui sozinha. Grava por cima, no mesmo tamanho, para funcionar com o disco cheio;
   * se o texto ficar cortado, o marcador vira ilegível, o que também só avisa.
   */
  async function markFailed(marker: Marker, held?: FileHandle): Promise<void> {
    const handle = held ?? (await open(join(dir, MARKER), "r+"));
    try {
      await handle.write(markerText({ ...marker, failed: true }).padEnd(markerText({ ...marker, failed: false }).length), 0);
      await handle.sync();
    } finally {
      if (!held) await handle.close();
    }
  }

  const removeMarker = () => retryBusy(() => rm(join(dir, MARKER), { force: true }));

  /** `true` se `action` deu certo; a falha vai só para o log. */
  const attempt = (what: string, action: Promise<unknown>) => action.then(() => true, (error: unknown) => {
    log(`${what}: ${errorText(error)}`);
    return false;
  });

  /** Último passo da restauração: se o marcador não sair, ela não terminou, embora os arquivos já tenham voltado. */
  const clearMarker = () => removeMarker().catch((error: unknown) => {
    throw new RestoreError(MARKER, true, error);
  });

  /** Nunca apaga cópia que uma restauração pendente cita. Tira da lista antes de apagar: em uso, ela fica inteira ou some. */
  async function remove(list: Copy[]): Promise<void> {
    const marker = await readMarker();
    if (marker === "unreadable") return;
    const cited = [marker?.copy, marker?.before, pending?.before];
    for (const copy of list.filter((item) => !cited.includes(item.id))) {
      const trash = join(dir, stagingName());
      await attempt(`limpeza da cópia ${copy.id}`, retryBusy(() => rename(join(dir, copy.id), trash)).then(() => rm(trash, { recursive: true, force: true })));
    }
  }

  async function rotate(): Promise<void> {
    const all = await copies();
    // Cópias com data no futuro são de quando o relógio esteve adiantado: não ocupam o lugar das de agora nem saem.
    const today = toLocalDate(now());
    const past = all.filter((copy) => copy.kind === "daily" && copy.date <= today);
    const daily = past.filter((copy) => !copy.id.includes(AHEAD));
    const kept = daily.slice(0, KEEP_DAILY);
    const weeks = new Set(kept.map((copy) => weekOf(copy.date)));
    const limit = weeks.size + KEEP_WEEKLY;
    const oldest = kept[KEEP_DAILY - 1];
    if (!oldest) return;
    const older = past.filter((copy) => copy.date < oldest.date);
    for (const copy of older) {
      if (weeks.size === limit || weeks.has(weekOf(copy.date))) continue;
      weeks.add(weekOf(copy.date));
      kept.push(copy);
    }
    // Estudos que encolheram para menos da metade podem ser um estrago: aí só as cópias também pequenas saem.
    const files = Math.max(...all.map((copy) => copy.files));
    const bytes = Math.max(...all.map((copy) => copy.bytes));
    const shrunk = (copy: Copy) => copy.files * 2 < files || copy.bytes * 2 < bytes;
    const newestShrunk = daily[0] !== undefined && shrunk(daily[0]);
    await remove(older.filter((copy) => !kept.includes(copy) && (!newestShrunk || shrunk(copy))));
  }

  /** O que a cópia mudaria nos estudos. Lança antes de qualquer troca se um destino não aceita gravação. */
  async function changedFiles(source: string): Promise<string[]> {
    const changed: string[] = [];
    for (const file of await filesIn(source)) {
      const target = join(root, file);
      const content = await readFile(join(source, file));
      try {
        vaultPathInfo(root, dirname(target), "directory");
        const current = await lstat(target).catch(() => null);
        // Antes da recusa por link físico: o que já está igual não vai ser gravado.
        if (current?.isFile() && content.equals(await readFile(target))) continue;
        if (vaultPathInfo(root, target, "file")) {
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

  /** A cópia com data no futuro cede o nome: senão, quando o dia chegasse, ele ficaria sem cópia. */
  async function renameAhead(all: Copy[], today: string): Promise<void> {
    const taken = new Set(all.map((copy) => copy.id));
    for (const { id, date, kind } of all) {
      if (kind !== "daily" || date <= today || id.includes(AHEAD)) continue;
      let n = 1;
      while (taken.has(`${id}${AHEAD}${n}`)) n++;
      await attempt(`cópia adiantada ${id}`, retryBusy(() => rename(join(dir, id), join(dir, `${id}${AHEAD}${n}`))));
    }
  }

  /** Cria a cópia de hoje se ainda não há. Nunca lança: a falha vai para o log e para `error()`. */
  async function ensureDaily(): Promise<void> {
    try {
      const today = toLocalDate(now());
      const all = await copies();
      await renameAhead(all, today);
      if (!all.some((copy) => copy.id === today) && (await create(today))) await attempt("limpeza das cópias", rotate());
      lastError = null;
    } catch (error) {
      const reason = failureReason(error);
      lastError = reason === "link" ? "unknown" : reason;
      log(`cópia diária falhou: ${errorText(error)}`);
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

  /**
   * Guarda o estado atual e só então repõe os arquivos da cópia; `false` quando ela não existe. Com `onlyOnce`, a
   * tentativa já começa anotada como falha: se for cortada, a próxima abertura só avisa.
   */
  async function restore(id: string, onlyOnce = false): Promise<boolean> {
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
      const created = (await create(preId())) ? preId() : null;
      // Depois de uma tentativa que não terminou, a cópia de agora pode ser a mistura: a boa continua sendo a da primeira.
      const unfinished = found === "unreadable" ? (pending ?? { before: null }) : (found ?? pending);
      const kept = unfinished?.before ?? null;
      const before = unfinished ? (kept !== null && taken.has(kept) ? kept : null) : created;
      const marker = { copy: id, before, token: randomBytes(6).toString("hex"), failed: onlyOnce };
      await writeMarker(marker);
      let handle: FileHandle | undefined;
      try {
        // Aberto desde já: na hora da falha, outro programa poderia impedir a abertura.
        await retryBusy(async () => { handle = await open(join(dir, MARKER), "r+"); });
        await writeBack(join(dir, id), files, marker.token);
        await clearMarker();
      } catch (error) {
        const unchanged = !(error instanceof RestoreError && error.partial) && unfinished === null;
        const marked = await attempt("marcador da restauração", markFailed(marker, handle));
        // Sem conseguir anotar a falha, o marcador sai: melhor perder o aviso na próxima abertura que cobrir estudo novo.
        const removed = (unchanged || !marked) && (await attempt("marcador da restauração", removeMarker()));
        if (!(unchanged && removed)) pending = { before };
        throw error;
      } finally {
        await handle?.close().catch(() => {});
      }
    } else {
      await clearMarker();
    }
    pending = null;
    await attempt("limpeza das cópias", prunePreRestore(id));
    return true;
  }

  /**
   * Na abertura, antes de qualquer outro uso dos estudos: conclui a restauração que um encerramento cortou. Como toda
   * restauração, guarda antes o estado atual. Nunca lança. É uma tentativa só, anotada antes de começar.
   */
  async function finishInterrupted(): Promise<void> {
    try {
      const marker = await readMarker();
      if (marker === null) return;
      pending = { before: marker === "unreadable" ? null : marker.before };
      if (marker === "unreadable" || marker.failed) return;
      if (!(await attempt("marcador da restauração", retryBusy(() => markFailed(marker))))) {
        await attempt("marcador da restauração", removeMarker());
        return;
      }
      try {
        if (!(await restore(marker.copy, true))) throw new Error(`a cópia ${marker.copy} não existe mais`);
        log(`restauração da cópia ${marker.copy} concluída na abertura`);
      } catch (error) {
        log(`restauração interrompida não pôde ser concluída: ${errorText(error)}`);
      }
    } catch (error) {
      pending ??= { before: null };
      log(`marcador da restauração: ${errorText(error)}`);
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
    interrupted: () => pending !== null,
    /** A cópia com os estudos como estavam antes dessa restauração, se dá para dizer qual é. */
    pendingBefore: () => pending?.before ?? null,
  };
}
