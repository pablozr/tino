import type { MessageBoxOptions } from "electron";
import { z } from "zod";
import { appendDiagnosticLine } from "../server/diagnostic-log";
import { rendererFailureMessages } from "./renderer-failure-messages";

type RendererFailureLanguage = keyof typeof rendererFailureMessages;

const reasonSchema = z.enum([
  "unresponsive", "clean-exit", "abnormal-exit", "killed", "crashed", "oom",
  "launch-failed", "integrity-failure", "memory-eviction",
]).catch("abnormal-exit");

export function rendererFailure(deps: {
  logFile: string;
  language: () => RendererFailureLanguage;
  stopped: () => boolean;
  ask: (options: MessageBoxOptions) => Promise<{ response: number }>;
  reload: () => void;
  quit: () => void;
}) {
  let asking = false;
  return async (reason: string): Promise<void> => {
    const cause = reasonSchema.parse(reason);
    if (deps.stopped() || cause === "clean-exit") return;
    const text = rendererFailureMessages[deps.language()];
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
      if (response === 0) deps.reload();
      else deps.quit();
    } catch {
      console.warn(text.recoveryFailed);
    } finally {
      asking = false;
    }
  };
}
