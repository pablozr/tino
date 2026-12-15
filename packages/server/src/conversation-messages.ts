import { localizeAgentAction, localizeAgentError, localizeToolStepLabel } from "@tino/agent";
import type { ActivityStep, ConversationEntry, Language } from "@tino/core";
import { serverMessages } from "./messages.ts";

/** Traduz só a cópia enviada ao cliente: o arquivo de conversa guarda os textos canônicos em português. */
export function localizeErrorMessage(error: NonNullable<ConversationEntry["error"]>, language: Language) {
  if (language === "pt") return error;
  if (error.message === serverMessages.pt.tutorFailedMidResponse) return { ...error, message: serverMessages[language].tutorFailedMidResponse };
  return { ...error, message: localizeAgentError(error.message, language) };
}

export function localizeStep(step: ActivityStep, language: Language): ActivityStep {
  return language === "pt" ? step : { ...step, label: localizeToolStepLabel(step.label, language) };
}

export function localizeConversationEntry(entry: ConversationEntry, language: Language): ConversationEntry {
  if (language === "pt") return entry;
  return {
    ...entry,
    ...(entry.error ? { error: localizeErrorMessage(entry.error, language) } : {}),
    ...(entry.activity ? { activity: { ...entry.activity, steps: entry.activity.steps.map((step) => localizeStep(step, language)) } } : {}),
    ...(entry.actions ? { actions: entry.actions.map((action) => localizeAgentAction(action, language)) } : {}),
  };
}
