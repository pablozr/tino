import type { Options } from "@anthropic-ai/claude-agent-sdk";

/** Chat ao vivo: deltas de texto e resumo do pensamento chegam como eventos antes da mensagem completa. */
export const CHAT_STREAM_OPTIONS = { includePartialMessages: true, thinking: { type: "adaptive", display: "summarized" } } satisfies Options;
