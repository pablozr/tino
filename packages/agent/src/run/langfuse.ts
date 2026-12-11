import { randomBytes } from "node:crypto";
import type { RunRecord } from "@tino/core";
import { z } from "zod";
import { WEB_TOOLS } from "../config/agent-options.ts";
import { TOOL_SETS } from "../tools/tool-sets.ts";

const TRACE_ENDPOINT = "https://cloud.langfuse.com/api/public/otel/v1/traces";
const REDACTED = "[REDACTED]";
const credentialsSchema = z.object({
  LANGFUSE_PUBLIC_KEY: z.string().trim().min(1),
  LANGFUSE_SECRET_KEY: z.string().trim().min(1),
});
const toolNames = new Set([...WEB_TOOLS, ...Object.values(TOOL_SETS).flat().map(({ name }) => name)]);
const promptName = /^(tutor|interview|session|author-(course|lesson|map)|discover-topics|grade-answers|follow-up|structured-repair)\.(system|user)$/;
const promptVersion = /^[a-f0-9]{12}(?:\+[a-f0-9]{12})?$/;
const modelName = /^(haiku|sonnet|opus|fable|default|claude-(?:(?:haiku|sonnet|opus|fable)-\d+(?:[.-]\d+)*|\d+(?:[.-]\d+)*-(?:haiku|sonnet|opus|fable)(?:-\d{8})?)(?:-latest)?)$/;

/** Projeta só medidas e identificadores técnicos previstos. Texto livre nunca entra no payload. */
function mask(record: RunRecord) {
  return {
    role: record.kind === "chat-turn" ? (Object.hasOwn(record.promptVersions, "interview.system") ? "interview" : "chat") : record.kind,
    model: record.model && modelName.test(record.model) ? record.model : REDACTED,
    prompts: Object.entries(record.promptVersions).map(([name, version]) => ({
      name: promptName.test(name) ? name : REDACTED,
      version: promptVersion.test(version) ? version : REDACTED,
    })),
    tools: record.toolCalls.map(({ name, ok, durationMs }) => ({
      name: toolNames.has(name) ? name : REDACTED,
      ok,
      durationMs,
    })),
  };
}

const attr = (key: string, stringValue: string) => ({ key, value: { stringValue } });

function tracePayload(record: RunRecord) {
  const { role, model, prompts, tools } = mask(record);
  const startTime = BigInt(Date.parse(record.startedAt)) * 1_000_000n;
  const duration = BigInt(Math.round(record.durationMs * 1_000_000));
  const span = {
    traceId: randomBytes(16).toString("hex"),
    spanId: randomBytes(8).toString("hex"),
    name: role,
    kind: 1,
    startTimeUnixNano: startTime.toString(),
    endTimeUnixNano: (startTime + duration).toString(),
    status: { code: record.outcome === "error" ? 2 : record.outcome === "ok" ? 1 : 0 },
    attributes: [
      attr("langfuse.observation.type", "generation"),
      attr("langfuse.observation.model.name", model),
      attr("langfuse.observation.input", JSON.stringify(REDACTED)),
      attr("langfuse.observation.output", JSON.stringify(REDACTED)),
      attr("langfuse.observation.metadata.promptVersions", JSON.stringify(prompts)),
      attr("langfuse.observation.metadata.toolCalls", JSON.stringify(tools)),
      attr("langfuse.observation.usage_details", JSON.stringify({
        input: record.usage.inputTokens,
        output: record.usage.outputTokens,
        cache_read_input_tokens: record.usage.cacheReadInputTokens,
        cache_creation_input_tokens: record.usage.cacheCreationInputTokens,
      })),
    ],
  };
  if (record.costUsdEstimate !== null) {
    span.attributes.push(attr("langfuse.observation.cost_details", JSON.stringify({ total: record.costUsdEstimate })));
  }
  return { resourceSpans: [{
    resource: { attributes: [attr("service.name", "tino")] },
    scopeSpans: [{ scope: { name: "tino.calibration" }, spans: [span] }],
  }] };
}

/** Mantém o registro local e tenta a exportação em segundo plano com as duas chaves, fora do CI. */
export function withLangfuse(
  env: Record<string, string | undefined>,
  onRun: (record: RunRecord) => void = () => {},
  fetchTrace: typeof fetch = fetch,
) {
  const credentials = credentialsSchema.safeParse(env);
  if (env["CI"] !== undefined || !credentials.success) return onRun;
  const { LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY } = credentials.data;
  const authorization = "Basic " + Buffer.from(LANGFUSE_PUBLIC_KEY + ":" + LANGFUSE_SECRET_KEY).toString("base64");
  return (record: RunRecord) => {
    onRun(record);
    if (record.kind === "judge") return;
    return (async () => {
      try {
        const response = await fetchTrace(TRACE_ENDPOINT, {
          method: "POST",
          headers: {
            authorization,
            "content-type": "application/json",
            "x-langfuse-ingestion-version": "4",
          },
          body: JSON.stringify(tracePayload(record)),
          signal: AbortSignal.timeout(2_000),
          redirect: "error",
        });
        await response.body?.cancel();
      } catch {
        // Métricas são opcionais. Nenhuma resposta do serviço ou credencial vai para o log.
      }
    })();
  };
}
