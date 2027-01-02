import type { ApiErrorBody } from "@tino/core";

type ErrorBody = ApiErrorBody["error"];

/** Texto do aluno acima do limite da rota; o tratador central escreve a frase, no idioma dele. */
export class TextTooLongError extends Error {
  readonly limit: number;

  constructor(limit: number) {
    super(`Texto acima de ${limit} caracteres.`);
    this.limit = limit;
  }
}

/** O erro que as rotas lançam de propósito; o tratador central o transforma em `ApiErrorBody`. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: ErrorBody["code"];
  readonly issues: ErrorBody["issues"];

  constructor(status: number, code: ErrorBody["code"], message: string, issues?: ErrorBody["issues"]) {
    super(message);
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}
