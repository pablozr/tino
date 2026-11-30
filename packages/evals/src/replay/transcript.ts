import { z } from "zod";
import { modelConfigSchema } from "@tino/core";

const headerSchema = z.object({
  kind: z.literal("header"),
  caseId: z.string().min(1),
  recordedAt: z.string().min(1),
  sdkVersion: z.string().min(1),
  claudeCodeVersion: z.string().min(1),
  models: modelConfigSchema,
  promptVersions: z.record(z.string(), z.string()),
  /** Transcrição escrita à mão, não gravada do SDK. */
  synthetic: z.boolean().optional(),
});
const sdkLineSchema = z.object({ kind: z.literal("sdk"), turn: z.number().int().min(0), message: z.record(z.string(), z.unknown()) });
const toolLineSchema = z.object({ kind: z.literal("tool"), turn: z.number().int().min(0), name: z.string().min(1), isError: z.boolean() });
const lineSchema = z.discriminatedUnion("kind", [headerSchema, sdkLineSchema, toolLineSchema]);

/** Lê um `.jsonl`: o cabeçalho na primeira linha, depois mensagens do SDK e resultados de ferramenta. */
export function parseTranscript(text: string) {
  const lines = text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line, index) => {
      const parsed = lineSchema.safeParse(JSON.parse(line));
      if (!parsed.success) throw new Error(`Transcrição inválida na linha ${index + 1}: ${parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`);
      return parsed.data;
    });
  const header = headerSchema.safeParse(lines[0]);
  if (!header.success) throw new Error("Transcrição inválida: a primeira linha deve ser o cabeçalho.");
  return {
    header: header.data,
    sdk: lines.filter((line) => line.kind === "sdk"),
    tools: lines.filter((line) => line.kind === "tool"),
  };
}

export function serializeTranscript(lines: z.infer<typeof lineSchema>[]): string {
  return `${lines.map((line) => JSON.stringify(lineSchema.parse(line))).join("\n")}\n`;
}
