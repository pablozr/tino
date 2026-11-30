import type { ApiErrorBody } from "@tino/core";
import type { ErrorRequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "./http-error.ts";

// Os erros do body-parser trazem um `type` textual.
const bodyParserErrorSchema = z.object({ type: z.string() });

type Failure = { status: number; error: ApiErrorBody["error"] };

function toFailure(err: unknown, log: (message: string) => void): Failure {
  if (err instanceof HttpError) {
    return { status: err.status, error: { code: err.code, message: err.message, ...(err.issues ? { issues: err.issues } : {}) } };
  }
  const bodyError = bodyParserErrorSchema.safeParse(err);
  const type = bodyError.success ? bodyError.data.type : "";
  if (type === "entity.too.large") return { status: 413, error: { code: "payload_too_large", message: "Corpo grande demais." } };
  if (type === "entity.parse.failed") return { status: 400, error: { code: "invalid_input", message: "JSON inválido." } };
  if (type === "charset.unsupported" || type === "encoding.unsupported") {
    return { status: 415, error: { code: "unsupported_media_type", message: "Codificação não suportada." } };
  }
  log(err instanceof Error ? (err.stack ?? err.message) : String(err));
  return { status: 500, error: { code: "internal", message: "erro interno" } };
}

/** Único ponto que escreve erro na resposta; a pilha vai só para o log, nunca para o corpo. */
export function createErrorHandler(log: (message: string) => void): ErrorRequestHandler {
  return (err, _req, res, _next) => {
    if (res.headersSent) {
      res.end();
      return;
    }
    const failure = toFailure(err, log);
    const body: ApiErrorBody = { error: failure.error };
    res.status(failure.status).json(body);
  };
}
