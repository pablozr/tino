import type { MessageBoxOptions } from "electron";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { appendDiagnosticLine } from "../server/diagnostic-log";
import { rendererFailureMessages } from "./renderer-failure-messages";

type RendererFailureLanguage = keyof typeof rendererFailureMessages;

const reasonSchema = z.enum([
  "unresponsive", "clean-exit", "abnormal-exit", "killed", "crashed", "oom",
  "launch-failed", "integrity-failure", "memory-eviction",
]).catch("abnormal-exit");

const languageSchema = z.strictObject({ language: z.enum(["pt", "en"]) });

function languageFor(file: string): RendererFailureLanguage {
  try {
    const parsed = languageSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? parsed.data.language : "pt";
  } catch {
    return "pt";
  }
}

export function rendererFailure(deps: {
  logFile: string;
  languageFile: string;
  stopped: () => boolean;
  ask: (options: MessageBoxOptions) => Promise<{ response: number }>;
  forceCrash: () => void;
  reload: () => void;
  quit: () => void;
}) {
  let asking = false;
  let recovering = false;
  let hung = false;
  return {
    /** A tela voltou a responder: se a pessoa escolher Recarregar, não há renderer preso para derrubar. */
    responsive(): void {
      hung = false;
    },
    async fail(reason: string): Promise<void> {
      const cause = reasonSchema.parse(reason);
      // Recarregar não tira um renderer travado do lugar: derrubamos e só recarregamos na queda que provocamos.
      if (recovering && cause !== "unresponsive") {
        recovering = false;
        asking = false;
        hung = false;
        if (deps.stopped()) return;
        deps.reload();
        return;
      }
      if (cause === "clean-exit") return;
      if (deps.stopped()) return;
      hung = cause === "unresponsive";
      const text = rendererFailureMessages[languageFor(deps.languageFile)];
      if (!appendDiagnosticLine(deps.logFile, `renderer ${cause}`)) console.warn(text.logFailed);
      if (asking) return;
      asking = true;
      try {
        const { response } = await deps.ask({
          type: "warning",
          title: text.title,
          message: cause === "unresponsive" ? text.unresponsive : text.stopped,
          detail: text.detail,
          buttons: [text.reload, text.close],
          defaultId: 0,
          cancelId: 1,
        });
        if (deps.stopped()) return;
        if (response !== 0) {
          deps.quit();
          return;
        }
        if (cause === "unresponsive" && hung) {
          recovering = true;
          try {
            deps.forceCrash();
          } catch (error) {
            recovering = false;
            throw error;
          }
          return;
        }
        deps.reload();
      } catch {
        console.warn(text.recoveryFailed);
      } finally {
        if (!recovering) asking = false;
      }
    },
  };
}
