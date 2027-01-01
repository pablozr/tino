import { addDays, courseProgress, localizeSession, nextReviewDay, nextStep, planWeek, sessionDays, shortStep, streakNote, studyDay, summarizeSession, toLocalDate } from "@tino/core";
import type { IndexPort, LanguagePreference, TodayResponse, VaultPort } from "@tino/core";
import { currentLanguage, localizeNotice } from "../messages.ts";
import { answerable, gradable, openReviewLessons, readLessonCards, ungradedCards } from "./read-lesson-cards.ts";
import { buildTrailView } from "./trail-view.ts";

/** `minutes` pede também o passo que cabe nesse tempo; nada é gravado. */
export async function buildTodayView(deps: { vault: VaultPort; index: IndexPort; now: () => Date; language?: LanguagePreference }, minutes?: number): Promise<TodayResponse> {
  const { vault, index } = deps;
  const language = await currentLanguage(deps.language);
  const today = toLocalDate(deps.now());
  const planRead = vault.readPlan();
  const [session, profile, plan, progress, courses, history, reviewState, assessments, studies, { routine }] = await Promise.all([
    vault.readToday(),
    vault.readProfile(),
    planRead,
    vault.readProgress(),
    planRead.then(async (plan) => plan?.currentCourse ? (await vault.listCourses(plan.currentCourse)).courses : []),
    index.history({ since: addDays(today, -13) }),
    vault.readReviewState(),
    vault.listAssessments(),
    vault.readStudies(),
    vault.readRoutine(),
  ]);

  // O índice pode estar atrasado em relação ao hoje.json recém-gravado; o arquivo manda.
  const days = history.sessions.filter((d) => d.date !== today);
  if (session?.date === today) days.push(summarizeSession(session));
  const last14 = sessionDays(days, today);

  const current = courses.find((c) => c.id === plan?.currentCourse);
  const trail = current ? await buildTrailView(vault, current.id, deps.now()) : null;
  const nextNode = trail?.next ? trail.units.flatMap((u) => u.nodes).find((n) => n.id === trail.next?.nodeId) : undefined;
  const storedSession = session?.date === today ? session : null;
  const focus = current && !studies.archived.includes(current.id) ? { course: current, trail } : null;
  const day = studyDay(routine, plan?.dailyMinutes, today);
  const waiting = ungradedCards(assessments);
  const cards = await readLessonCards(vault, [...waiting, ...(storedSession ? openReviewLessons(storedSession) : [])]);
  // O passo e as telas de revisão partem da mesma sessão: o que um propõe, a outra consegue abrir.
  const usable = storedSession && answerable(storedSession, cards);
  const localized = usable && localizeSession(usable, language);
  const stepInput = { now: deps.now(), session: usable, reviewState, focus, progress, assessments };
  return {
    // Um hoje.json de outro dia ainda não foi arquivado pelo ensure: não é a sessão de hoje.
    session: localized ? { ...localized, notice: localizeNotice(localized.notice, language) } : null,
    needsInterview: profile === null,
    andamento: {
      plan: plan ? planWeek(plan, today) : null,
      course: current ? { id: current.id, title: current.title, ...courseProgress(current, progress) } : null,
      last14,
      sessions14: last14.filter(Boolean).length,
      // A nota conta dias corridos: com rotina, ela cobraria os dias livres.
      streakNote: day.source === "routine" ? null : streakNote(last14, language),
      trail: current && trail && trail.mapped !== "none" && nextNode ? { courseId: current.id, courseTitle: current.title, label: nextNode.label } : null,
    },
    nextReview: nextReviewDay(reviewState, today, session?.date === today),
    nextStep: nextStep(stepInput),
    studyDay: day,
    ungraded: gradable(waiting, cards),
    ...(minutes === undefined ? {} : { shortStep: shortStep(stepInput, minutes) }),
  };
}
