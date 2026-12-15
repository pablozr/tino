import type { Language, TutorErrorKind } from "@tino/core";
import { agentMessages } from "../messages.ts";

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

export function tutorErrorMessage(kind: TutorErrorKind, language: Language = "pt"): string {
  return agentMessages[language].errors[kind];
}
