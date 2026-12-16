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
  [/(?:token|session|login|credential)s?\s+(?:has\s+|have\s+)?expired|expired\s+(?:token|session|login|credential)/i, "auth"],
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
  limit: "O pedido parou por um limite ou por um problema de cobrança. Se o pedido for longo, divida-o em partes. Se atingiu o limite de uso, tente mais tarde. Se houver problema de cobrança, confira sua assinatura do Claude.",
  auth: "Abra o terminal e execute `claude auth login`. Entre no navegador com a conta da sua assinatura do Claude, volte ao Tino e tente de novo.",
  network: "O Tino não conseguiu se comunicar com o Claude. Confira se a internet está funcionando e tente de novo.",
  invalid: "O Tino não conseguiu usar a resposta do orientador. Tente de novo. Se continuar, reformule seu pedido.",
  timeout: "A resposta do orientador demorou mais do que o Tino podia esperar. Tente de novo. Se continuar, divida o pedido em partes menores.",
  unknown: "Ocorreu um erro inesperado ao pedir a resposta do orientador. Tente de novo. Se continuar, feche e reabra o Tino.",
};

export function tutorErrorMessage(kind: TutorErrorKind): string {
  return MESSAGES[kind];
}
