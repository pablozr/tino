import { randomBytes } from "node:crypto";
import type { RunRecord } from "@tino/core";
import { WEB_TOOLS } from "../config/agent-options.ts";
import { TOOL_SETS } from "../tools/tool-sets.ts";
import { recordLangfuseTrace } from "./langfuse-ledger.ts";
import { langfuseProject } from "./langfuse-project.ts";

const REDACTED = "[REDACTED]";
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

function tracePayload(record: RunRecord, traceId: string) {
  const { role, model, prompts, tools } = mask(record);
  const startTime = BigInt(Date.parse(record.startedAt)) * 1_000_000n;
  const duration = BigInt(Math.round(record.durationMs * 1_000_000));
  const span = {
    traceId,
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

/** Mantém o registro local e tenta a exportação em segundo plano no projeto fictício configurado, fora do CI. */
export function withLangfuse(
  env: Record<string, string | undefined>,
  onRun: (record: RunRecord) => void = () => {},
  fetchTrace: typeof fetch = fetch,
) {
  const project = langfuseProject(env, fetchTrace);
  if (!project) return onRun;
  let verified: Promise<void> | undefined;
  return (record: RunRecord) => {
    onRun(record);
    if (record.kind === "judge") return;
    return (async () => {
      try {
        verified ??= project.verify().catch(error => {
          verified = undefined;
          throw error;
        });
        await verified;
        const traceId = randomBytes(16).toString("hex");
        const body = JSON.stringify(tracePayload(record, traceId));
        recordLangfuseTrace(project.file, project.origin, project.id, traceId, Date.parse(record.startedAt));
        const response = await project.request("/api/public/otel/v1/traces", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-langfuse-ingestion-version": "4",
          },
          body,
        });
        await response.body?.cancel();
      } catch {
        // Métricas são opcionais. O ID permanece registrado mesmo se a entrega for incerta.
      }
    })();
  };
}
