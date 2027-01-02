import type { ConversationEntry } from "../conversation/conversation.types.ts";
import type { CourseSummary } from "../course/course.types.ts";
import { chosenTrial } from "../direction/trial.rules.ts";
import type { DirectionRecord } from "../direction/direction.types.ts";
import { completedLessonIds, courseProgress } from "../progress/progress.rules.ts";
import type { Progress } from "../progress/progress.types.ts";
import type { SavedItem } from "../saved/saved.types.ts";
import type { TutorContext } from "./tutor.types.ts";

const MAX_SAVED_OPEN = 8;
const LONG_HISTORY_ENTRIES = 24;
const RECENT_ENTRIES_AFTER_SUMMARY = 6;
const MAX_HISTORY_EXCERPTS = 4;
const MAX_EXCERPT_CHARACTERS = 140;
/** Abaixo disso a conversa de hoje ainda não se sustenta sozinha; também é quanto se leva do dia anterior. */
const PREVIOUS_DAY_ENTRIES = 6;
const MAX_PREVIOUS_CHARACTERS = 500;

function summarizeHistory(entries: ConversationEntry[]): NonNullable<TutorContext["historySummary"]> {
  const valid = entries.filter((entry) => !entry.error && entry.text.trim());
  const latest = valid.slice(-MAX_HISTORY_EXCERPTS);
  const firstRequest = valid.find((entry) => entry.role === "user");
  const excerpts = firstRequest && !latest.includes(firstRequest)
    ? [firstRequest, ...latest.slice(1)]
    : latest;

  return excerpts.map(({ role, text }) => {
    const characters = Array.from(text.trim().replace(/\s+/g, " "));
    return {
      role,
      text: characters.length > MAX_EXCERPT_CHARACTERS
        ? `${characters.slice(0, MAX_EXCERPT_CHARACTERS - 1).join("")}…`
        : characters.join(""),
    };
  });
}

/** Corta pelo começo: o que ficou combinado costuma estar no fim da mensagem. */
function endOf({ role, text }: ConversationEntry): Pick<ConversationEntry, "role" | "text"> {
  const characters = Array.from(text.trim());
  return { role, text: characters.length > MAX_PREVIOUS_CHARACTERS ? `…${characters.slice(1 - MAX_PREVIOUS_CHARACTERS).join("")}` : characters.join("") };
}

/** O que o orientador precisa saber do Rumo. Região e pista colada ficam de fora: serviam só à pesquisa. */
function directionContext(record: DirectionRecord, today: string): TutorContext["direction"] {
  const chosen = chosenTrial(record);
  if (!chosen) return undefined;
  const { work, goal, weighs, weeklyMinutes } = record.brief;
  const { question, task, goodSign } = chosen.direction.experiment;
  const state = record.chosen?.closed?.outcome ?? (chosen.endsOn < today ? "ended" : "running");
  return { title: chosen.direction.title, work, goal, weighs, weeklyMinutes, trial: { question, task, goodSign, endsOn: chosen.endsOn, state } };
}

export function buildTutorContext(input: {
  profileExists: boolean;
  lesson?: TutorContext["lesson"];
  recent: ConversationEntry[];
  /** Última conversa geral antes de hoje; não vale para a conversa de um curso. */
  previousDay?: { date: string; entries: ConversationEntry[] } | null;
  limit?: number;
  saved?: SavedItem[];
  savedId?: string;
  study?: { course: CourseSummary; progress: Progress };
  /** Só na conversa geral: o rumo vigente e o curso em foco. */
  direction?: { record: DirectionRecord; today: string };
  current?: { course: CourseSummary; progress: Progress };
}): TutorContext {
  const { profileExists, lesson, recent, previousDay, limit = 12, saved = [], savedId, study, current } = input;
  const direction = input.direction && directionContext(input.direction.record, input.direction.today);
  const open = saved.filter((item) => item.status === "open");
  const savedFocus = savedId ? open.find((item) => item.id === savedId) : undefined;
  const savedOpen = open
    .filter((item) => item !== savedFocus)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .slice(0, MAX_SAVED_OPEN);
  const completed = new Set(study ? completedLessonIds(study.course, study.progress) : []);
  const compact = limit > 0 && recent.length > LONG_HISTORY_ENTRIES;
  const keep = compact ? Math.min(limit, RECENT_ENTRIES_AFTER_SUMMARY) : limit;
  const historySummary = compact ? summarizeHistory(recent.slice(0, -keep)) : [];
  const previous = previousDay && recent.length < PREVIOUS_DAY_ENTRIES
    ? previousDay.entries.filter((entry) => !entry.error && entry.text.trim()).slice(-PREVIOUS_DAY_ENTRIES).map(endOf)
    : [];
  return {
    // Quem escolheu uma direção já contou no Rumo o que a entrevista perguntaria.
    mode: profileExists || direction ? "normal" : "interview",
    ...(lesson ? { lesson } : {}),
    recent: keep > 0 ? recent.slice(-keep) : [],
    ...(historySummary.length > 0 ? { historySummary } : {}),
    ...(previousDay && previous.length > 0 ? { previousDay: { date: previousDay.date, entries: previous } } : {}),
    ...(savedFocus ? { savedFocus } : {}),
    ...(savedOpen.length > 0 ? { savedOpen } : {}),
    ...(study
      ? {
          study: {
            courseId: study.course.id,
            title: study.course.title,
            goal: study.course.goal,
            lessons: study.course.lessons.map((l) => ({ id: l.id, title: l.title, done: completed.has(l.id) })),
            planned: study.course.planned.map((o) => ({ id: o.id, title: o.title })),
          },
        }
      : {}),
    ...(direction ? { direction } : {}),
    ...(current ? { current: { courseId: current.course.id, title: current.course.title, ...courseProgress(current.course, current.progress) } } : {}),
  };
}
