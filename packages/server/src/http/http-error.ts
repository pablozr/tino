import type { ApiErrorBody } from "@tino/core";

type ErrorBody = ApiErrorBody["error"];

/** O único erro que as rotas lançam de propósito; o tratador central o transforma em `ApiErrorBody`. */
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
