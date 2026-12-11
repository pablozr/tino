import type { TutorErrorKind } from "@tino/core";

const BY_ASSISTANT_ERROR: Record<string, TutorErrorKind> = {
  authentication_failed: "auth",
  oauth_org_not_allowed: "auth",
  account_on_hold: "auth",
  verification_required: "auth",
  cloud_credential_error: "auth",
  rate_limit: "limit",
  billing_error: "limit",
  overloaded: "limit",
  invalid_request: "invalid",
  model_not_found: "invalid",
  max_output_tokens: "invalid",
  server_error: "network",
};

const BY_SUBTYPE: Record<string, TutorErrorKind> = {
  error_max_turns: "limit",
  error_max_budget_usd: "limit",
  error_max_structured_output_retries: "invalid",
};

const MESSAGE_PATTERNS: [RegExp, TutorErrorKind][] = [
  [/timed? ?out|timeout|ETIMEDOUT/i, "timeout"],
  [/ECONN|ENOTFOUND|EAI_AGAIN|fetch failed|network|socket/i, "network"],
  [/authenticat|not logged in|\/login|401|api key/i, "auth"],
  [/rate.?limit|429|quota|usage limit/i, "limit"],
];

export function classifyError(input: { timedOut?: boolean; assistantError?: string | null; subtype?: string; message?: string }): TutorErrorKind {
  if (input.timedOut) return "timeout";
  const fromAssistant = input.assistantError ? BY_ASSISTANT_ERROR[input.assistantError] : undefined;
  if (fromAssistant) return fromAssistant;
  const fromSubtype = input.subtype ? BY_SUBTYPE[input.subtype] : undefined;
  if (fromSubtype) return fromSubtype;
  const message = input.message ?? "";
  return MESSAGE_PATTERNS.find(([pattern]) => pattern.test(message))?.[1] ?? "unknown";
}

const MESSAGES: Record<TutorErrorKind, string> = {
  limit: "O orientador atingiu um limite (uso, tempo de conversa ou custo). Tente de novo em instantes.",
  auth: "Abra o terminal e execute `claude auth login`. Entre no navegador com a conta da sua assinatura do Claude, volte ao Tino e tente de novo.",
  network: "Sem conexão com o Claude agora. Confira a internet e tente de novo.",
  invalid: "O orientador devolveu uma resposta que não consegui usar. Tente de novo.",
  timeout: "O orientador demorou demais e eu interrompi. Tente de novo.",
  unknown: "Algo deu errado com o orientador. Tente de novo.",
};

export function tutorErrorMessage(kind: TutorErrorKind): string {
  return MESSAGES[kind];
}
