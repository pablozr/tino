import type { LanguagePreference } from "@tino/core";
import { applyConceptMap, conceptMapTargets, pickNextLesson } from "@tino/core";
import type { TutorPort, VaultPort } from "@tino/core";
import { currentLanguage, serverMessages } from "../messages.ts";

/** Orientador de mentira para desenvolver e testar sem gastar a assinatura. `delayMs` espaça os eventos para ver o stream. */
export function createFakeTutor(deps: { vault: VaultPort; delayMs: number; language?: LanguagePreference }): TutorPort {
  const { vault, delayMs } = deps;
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  return {
    async *chat() {
      const t = serverMessages[await currentLanguage(deps.language)].fake;
      yield { type: "status", text: t.status };
      for (const text of t.thinking) {
        await pause();
        yield { type: "thinking", text };
      }
      yield { type: "step_start", id: "fake-1", kind: "read", label: t.readLesson, detail: "cursos/exemplo/01-primeira.md" };
      await pause();
      yield { type: "step_end", id: "fake-1", ok: true, ms: delayMs };
      yield { type: "step_start", id: "fake-2", kind: "search", label: t.searchNotes, detail: t.searchDetail };
      await pause();
      yield { type: "step_end", id: "fake-2", ok: true, ms: delayMs };
      yield { type: "action", action: { verb: "changed", target: "session", label: t.action } };
      for (let i = 0; i < t.demoReply.length; i += 24) {
        await pause();
        yield { type: "text_delta", text: t.demoReply.slice(i, i + 24) };
      }
      yield { type: "text", text: t.demoReply };
    },
    async generateSession() {
      const t = serverMessages[await currentLanguage(deps.language)].fake;
      const [{ courses }, progress, plan] = await Promise.all([vault.listCourses(), vault.readProgress(), vault.readPlan()]);
      const next = pickNextLesson(courses, progress, plan?.currentCourse);
      if (!next) return { ok: false, error: { kind: "invalid", message: t.noPendingLesson } };

      return { ok: true, value: { rationale: t.rationale, items: [{ kind: "lesson", lessonRef: next.ref }] } };
    },
    async buildConceptMap({ course, lessons }) {
      const targets = new Map(conceptMapTargets(course, lessons).map((t) => [t.id, t]));
      const outline: { id: string; concepts: { id: string; label: string; requires?: string[] }[] }[] = [];
      let previous: string | undefined;
      for (const item of course.outline) {
        const target = targets.get(item.id);
        if (target) {
          const own = target.mustInclude.length > 0;
          const concepts = (own ? target.mustInclude : [target.id]).map((id, i) => ({ id, label: own ? id.replaceAll("-", " ") : target.title, ...(i === 0 && previous ? { requires: [previous] } : {}) }));
          outline.push({ id: item.id, concepts });
          previous = concepts[0]!.id;
        } else previous = item.concepts?.[0]?.id;
      }
      const applied = applyConceptMap(course, lessons, { outline: outline.filter((o) => targets.has(o.id)) });
      return applied.ok ? applied : { ok: false, error: { kind: "invalid", message: applied.error.map((i) => i.message).join(" ") } };
    },
    status: () => ({ apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null }),
    close: async () => {},
  };
}
