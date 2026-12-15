import type { MessageBoxOptions } from "electron";
import { appendFileSync, readFileSync } from "node:fs";
import { z } from "zod";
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
  reload: () => void;
  quit: () => void;
}) {
  let asking = false;
  return async (reason: string): Promise<void> => {
    const cause = reasonSchema.parse(reason);
    if (deps.stopped() || cause === "clean-exit") return;
    const text = rendererFailureMessages[languageFor(deps.languageFile)];
    try {
      appendFileSync(deps.logFile, `${new Date().toISOString()} renderer ${cause}\n`);
    } catch {
      console.warn(text.logFailed);
    }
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
