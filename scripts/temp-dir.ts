import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// No Windows o antivírus ou um processo que acabou de fechar ainda pode segurar arquivos por alguns instantes.
const CLEANUP_RETRIES = { maxRetries: 10, retryDelay: 200 };

/** Apaga uma pasta temporária com novas tentativas, como o smoke portátil faz. */
export async function removeTempDir(
  dir: string,
  retries: { maxRetries: number; retryDelay: number } = CLEANUP_RETRIES,
): Promise<void> {
  await rm(dir, { recursive: true, force: true, ...retries });
}

/**
 * Cria a pasta temporária, roda o ensaio e apaga a pasta com novas tentativas.
 * Se o ensaio falhar, o erro original é o que sai; a falha da limpeza só é registrada ao lado.
 * Se o ensaio passar, uma pasta que continua presa depois das tentativas reprova.
 */
export async function withTempDir<T>(
  prefix: string,
  run: (dir: string) => Promise<T>,
  retries: { maxRetries: number; retryDelay: number } = CLEANUP_RETRIES,
): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  let result: T;
  try {
    result = await run(dir);
  } catch (error) {
    try {
      await removeTempDir(dir, retries);
    } catch (cleanupError) {
      const reason = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
      console.error(`Limpeza da pasta temporária ${dir} falhou depois do erro do ensaio: ${reason}`);
    }
    throw error;
  }
  await removeTempDir(dir, retries);
  return result;
}
