import { addDays, courseProgress, localizeSession, nextReviewDay, nextStep, planWeek, sessionDays, streakNote, summarizeSession, toLocalDate } from "@tino/core";
import type { IndexPort, LanguagePreference, TodayResponse, VaultPort } from "@tino/core";
import { currentLanguage, localizeNotice } from "../messages.ts";
import { buildTrailView } from "./trail-view.ts";

export async function buildTodayView(deps: { vault: VaultPort; index: IndexPort; now: () => Date; language?: LanguagePreference }): Promise<TodayResponse> {
  const { vault, index } = deps;
  const language = await currentLanguage(deps.language);
  const today = toLocalDate(deps.now());
  const planRead = vault.readPlan();
  const [session, profile, plan, progress, courses, history, reviewState, assessments, studies] = await Promise.all([
    vault.readToday(),
    vault.readProfile(),
    planRead,
    vault.readProgress(),
    planRead.then(async (plan) => plan?.currentCourse ? (await vault.listCourses(plan.currentCourse)).courses : []),
    index.history({ since: addDays(today, -13) }),
    vault.readReviewState(),
    vault.listAssessments(),
    vault.readStudies(),
  ]);

  // O índice pode estar atrasado em relação ao hoje.json recém-gravado; o arquivo manda.
  const days = history.sessions.filter((d) => d.date !== today);
  if (session?.date === today) days.push(summarizeSession(session));
  const last14 = sessionDays(days, today);

  const current = courses.find((c) => c.id === plan?.currentCourse);
  const trail = current ? await buildTrailView(vault, current.id, deps.now()) : null;
  const nextNode = trail?.next ? trail.units.flatMap((u) => u.nodes).find((n) => n.id === trail.next?.nodeId) : undefined;
  const storedSession = session?.date === today ? session : null;
  const localized = storedSession ? localizeSession(storedSession, language) : null;
  const focus = current && !studies.archived.includes(current.id) ? { course: current, trail } : null;
  return {
    // Um hoje.json de outro dia ainda não foi arquivado pelo ensure: não é a sessão de hoje.
    session: localized ? { ...localized, notice: localizeNotice(localized.notice, language) } : null,
    needsInterview: profile === null,
    andamento: {
      plan: plan ? planWeek(plan, today) : null,
      course: current ? { id: current.id, title: current.title, ...courseProgress(current, progress) } : null,
      last14,
      sessions14: last14.filter(Boolean).length,
      streakNote: streakNote(last14, language),
      trail: current && trail && trail.mapped !== "none" && nextNode ? { courseId: current.id, courseTitle: current.title, label: nextNode.label } : null,
    },
    nextReview: nextReviewDay(reviewState, today, session?.date === today),
    nextStep: nextStep({ now: deps.now(), session: storedSession, reviewState, focus, progress, assessments }),
  };
}
