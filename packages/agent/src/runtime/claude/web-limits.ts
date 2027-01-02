import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { WebLimits } from "../model-runtime.ts";

const fetchInputSchema = z.object({ url: z.string() });
const fetchResponseSchema = z.object({ code: z.number() });

function parseFetch(input: unknown): URL | null {
  const url = fetchInputSchema.safeParse(input).data?.url;
  return url !== undefined && URL.canParse(url) ? new URL(url) : null;
}

const siteOf = (url: URL) => url.hostname.replace(/^www\./, "");

const WRITE_NOW = "Não tente de novo: responda com o que já leu.";

/**
 * Nega a busca ou a página que passa do limite da sessão. Página que falha conta, e o site dela não recebe outro pedido:
 * sem isso, um site fora do ar ou um endereço errado vira uma sequência de tentativas. PDF nem é aberto, porque o WebFetch
 * devolve só o binário dele.
 */
export function webLimitHooks(limits: WebLimits): NonNullable<Options["hooks"]> {
  let searches = 0;
  let pages = 0;
  const failedSites = new Set<string>();

  const refusal = (tool: string, input: unknown): string | null => {
    if (tool === "WebSearch") return ++searches > limits.searches ? `Limite de ${limits.searches} buscas atingido. ${WRITE_NOW}` : null;
    const url = parseFetch(input);
    if (url?.pathname.toLowerCase().endsWith(".pdf")) return "PDF não é lido aqui. Use uma página HTML.";
    if (url && failedSites.has(siteOf(url))) return `O site ${siteOf(url)} já falhou. Use outro site ou responda com o que já leu.`;
    return ++pages > limits.pages ? `Limite de ${limits.pages} páginas atingido. ${WRITE_NOW}` : null;
  };
  const markFailed = (input: unknown) => {
    const url = parseFetch(input);
    if (url) failedSites.add(siteOf(url));
  };

  return {
    PreToolUse: [{
      matcher: "WebSearch|WebFetch",
      hooks: [async (event) => {
        if (event.hook_event_name !== "PreToolUse") return {};
        const reason = refusal(event.tool_name, event.tool_input);
        return reason === null ? {} : { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } };
      }],
    }],
    // Um 404 volta como sucesso da ferramenta; só o código da resposta mostra que a página não veio.
    PostToolUse: [{
      matcher: "WebFetch",
      hooks: [async (event) => {
        if (event.hook_event_name === "PostToolUse" && (fetchResponseSchema.safeParse(event.tool_response).data?.code ?? 0) >= 400) markFailed(event.tool_input);
        return {};
      }],
    }],
    PostToolUseFailure: [{
      matcher: "WebFetch",
      hooks: [async (event) => {
        if (event.hook_event_name === "PostToolUseFailure") markFailed(event.tool_input);
        return {};
      }],
    }],
  };
}
