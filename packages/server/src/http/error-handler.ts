import { basename } from "node:path";
import type { ApiErrorBody, LanguagePreference } from "@tino/core";
import { NewerFileError } from "@tino/vault";
import type { ErrorRequestHandler } from "express";
import { z } from "zod";
import { serverMessages, serverMessagesFor } from "../messages.ts";
import { HttpError, TextTooLongError } from "./http-error.ts";

type ServerMessages = typeof serverMessages.pt;

// Os erros do body-parser trazem um `type` textual.
const bodyParserErrorSchema = z.object({ type: z.string() });

// Falhas do sistema de arquivos. `spawn` fica de fora: ali o EPERM é de um programa, e não de um arquivo do aluno.
const fileErrorSchema = z.object({
  code: z.enum(["EPERM", "EACCES", "EBUSY", "ENOSPC"]),
  syscall: z.string().refine((name) => !name.startsWith("spawn")),
  path: z.string().optional(),
  dest: z.string().optional(),
});

type Failure = { status: number; error: ApiErrorBody["error"] };

/** O que impediu de gravar ou abrir um arquivo, sem o caminho da máquina; `null` se o erro é outro. */
function storageMessage(err: unknown, reading: boolean, t: ServerMessages): string | null {
  const { data } = fileErrorSchema.safeParse(err);
  if (!data) return null;
  if (data.code === "ENOSPC") return t.diskFull;
  // A gravação passa por um temporário, que não diz nada ao aluno: o nome que importa é o do arquivo final.
  const file = basename(data.dest ?? data.path ?? "").replace(/\.tmp-[0-9a-f]+$/, "");
  if (file === "") return null;
  return reading ? t.openBlocked(file) : t.saveBlocked(file);
}

function toFailure(err: unknown, reading: boolean, log: (message: string) => void, t: ServerMessages): Failure {
  if (err instanceof HttpError) {
    return { status: err.status, error: { code: err.code, message: err.message, ...(err.issues ? { issues: err.issues } : {}) } };
  }
  if (err instanceof TextTooLongError) return { status: 400, error: { code: "invalid_input", message: t.textTooLong(err.limit) } };
  const bodyError = bodyParserErrorSchema.safeParse(err);
  const type = bodyError.success ? bodyError.data.type : "";
  if (type === "entity.too.large") return { status: 413, error: { code: "payload_too_large", message: t.payloadTooLarge } };
  if (type === "entity.parse.failed") return { status: 400, error: { code: "invalid_input", message: t.invalidJson } };
  if (type === "charset.unsupported" || type === "encoding.unsupported") {
    return { status: 415, error: { code: "unsupported_media_type", message: t.unsupportedEncoding } };
  }
  log(err instanceof Error ? (err.stack ?? err.message) : String(err));
  if (err instanceof NewerFileError) return { status: 503, error: { code: "storage_failed", message: t.newerFile(err.file) } };
  const storage = storageMessage(err, reading, t);
  if (storage !== null) return { status: 503, error: { code: "storage_failed", message: storage } };
  return { status: 500, error: { code: "internal", message: t.internalError } };
}

/** Único ponto que escreve erro na resposta; a pilha vai só para o log, nunca para o corpo. */
export function createErrorHandler(log: (message: string) => void, language?: LanguagePreference): ErrorRequestHandler {
  return async (err, req, res, _next) => {
    if (res.headersSent) {
      res.end();
      return;
    }
    const t = await serverMessagesFor(language).catch(() => serverMessages.pt);
    const failure = toFailure(err, req.method === "GET", log, t);
    const body: ApiErrorBody = { error: failure.error };
    res.status(failure.status).json(body);
  };
}
