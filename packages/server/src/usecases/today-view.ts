import { addDays, cardQuestion, courseEvidence, courseProgress, currentDirection, learningChanges, lessonRefKey, localizeSession, nextReviewDay, nextStep, openRequest, parseReviewCardKey, planWeek, sessionDays, shortStep, streakNote, studiedDates, studyDay, summarizeSession, toLocalDate, weekClosing, weekStart } from "@tino/core";
import type { Assessment, ConversationEntry, IndexPort, LanguagePreference, TodayResponse, VaultPort } from "@tino/core";
import { currentLanguage, localizeNotice } from "../messages.ts";
import { readTrialClosing } from "./direction-view.ts";
import { profileExists } from "./general-focus.ts";
import { answerable, gradable, openReviewLessons, readLessonCards, ungradedCards } from "./read-lesson-cards.ts";
import { readOutlineLessons } from "./read-outline-lessons.ts";
import { buildTrailView } from "./trail-view.ts";

/** A conversa geral de hoje ou, sem ela, a última antes. Uma que não abre não derruba o Agora. */
async function lastConversation(vault: VaultPort, today: string): Promise<{ date: string; entries: ConversationEntry[] } | null> {
  const entries = await vault.readConversation(today).catch(() => []);
  return entries.length > 0 ? { date: today, entries } : vault.readLastConversationBefore(today).catch(() => null);
}

/** `minutes` pede também o passo que cabe nesse tempo; nada é gravado. `answering` diz se a conversa geral espera resposta. */
export async function buildTodayView(deps: { vault: VaultPort; index: IndexPort; now: () => Date; language?: LanguagePreference; answering?: () => boolean }, minutes?: number): Promise<TodayResponse> {
  const { vault, index } = deps;
  const language = await currentLanguage(deps.language);
  const today = toLocalDate(deps.now());
  const planRead = vault.readPlan();
  const [session, hasProfile, plan, progress, courses, history, reviewState, assessments, studies, { routine, revision }, trial, conversation] = await Promise.all([
    vault.readToday(),
    profileExists(vault),
    planRead,
    vault.readProgress(),
    planRead.then(async (plan) => plan?.currentCourse ? (await vault.listCourses(plan.currentCourse)).courses : []),
    // As duas semanas antes desta, que o fechamento lê; nunca menos que os 14 dias do andamento.
    index.history({ since: addDays(weekStart(today), -14) }),
    vault.readReviewState(),
    vault.listAssessments(),
    vault.readStudies(),
    vault.readRoutine(),
    vault.listDirections().then((records) => readTrialClosing(vault, currentDirection(records), today)),
    lastConversation(vault, today),
  ]);

  // O índice pode estar atrasado em relação ao hoje.json recém-gravado; o arquivo manda.
  const days = history.sessions.filter((d) => d.date !== today);
  if (session?.date === today) days.push(summarizeSession(session));
  const last14 = sessionDays(studiedDates(days, assessments).map((date) => ({ date, itemsDone: 1 })), today);

  const lessonsOn = Object.values(progress.lessons).flatMap(({ completedAt }) => (completedAt ? [toLocalDate(new Date(completedAt))] : []));
  const studiedOn = [
    // A última sessão só vai para o histórico quando a de hoje é montada.
    ...(session ? [...history.sessions.filter((d) => d.date !== session.date), summarizeSession(session)] : history.sessions).filter((d) => d.itemsDone > 0).map((d) => d.date),
    ...lessonsOn,
    ...assessments.map(({ answeredAt }) => toLocalDate(new Date(answeredAt))),
  ];
  const closing = revision === null ? null : weekClosing({ routine, today, studiedOn, lessonsOn });

  const current = courses.find((c) => c.id === plan?.currentCourse);
  const trail = current ? await buildTrailView(vault, current.id, deps.now()) : null;
  const nextNode = trail?.next ? trail.units.flatMap((u) => u.nodes).find((n) => n.id === trail.next?.nodeId) : undefined;
  const storedSession = session?.date === today ? session : null;
  const focus = current && !studies.archived.includes(current.id) ? { course: current, trail } : null;
  const day = studyDay(routine, plan?.dailyMinutes, today);
  const waiting = ungradedCards(assessments);
  const scheduled = Object.entries(reviewState.cards).map(([key, card]) => ({ key, card, ...parseReviewCardKey(key) }));
  const cards = await readLessonCards(vault, [...waiting, ...scheduled, ...(storedSession ? openReviewLessons(storedSession) : [])]);
  // O cartão de aula apagada ou retirado dela continua no revisao.json, mas não volta a aparecer: fica fora das contas.
  const existing = scheduled.filter(({ courseId, lessonId, cardId }) => cards.get(lessonRefKey({ courseId, lessonId }))?.has(cardId));
  const shown = { ...reviewState, cards: Object.fromEntries(existing.map(({ key, card }) => [key, card])) };
  // O passo e as telas de revisão partem da mesma sessão: o que um propõe, a outra consegue abrir.
  const usable = storedSession && answerable(storedSession, cards);
  const localized = usable && localizeSession(usable, language);
  // Cartão de estudo arquivado não é o que "ainda falha": a pessoa o deixou de lado.
  const active = new Map(existing.flatMap(({ key, courseId, lessonId, cardId }) =>
    studies.archived.includes(courseId) ? [] : [[key, cards.get(lessonRefKey({ courseId, lessonId }))!.get(cardId)!] as const]));
  const promptOf = (key: string, last: Assessment) => {
    const card = active.get(key);
    return card && cardQuestion(card, last.variant)?.prompt;
  };
  const now = deps.now();
  const course = focus && (await vault.readCourse(focus.course.id));
  const evidence = course?.ok
    ? courseEvidence({ course: course.value, lessons: await readOutlineLessons(vault, course.value), assessments, reviewState: shown, session: usable, progress, now })
    : null;
  const stepInput = { now, session: usable, reviewState: shown, focus, progress, assessments, weakBase: evidence?.weakBase ?? null, otherBases: evidence?.otherBases ?? [], trial };
  const step = nextStep(stepInput);
  return {
    // Um hoje.json de outro dia ainda não foi arquivado pelo ensure: não é a sessão de hoje.
    session: localized ? { ...localized, notice: localizeNotice(localized.notice, language) } : null,
    needsInterview: !hasProfile,
    andamento: {
      plan: plan ? planWeek(plan, today) : null,
      course: focus ? { id: focus.course.id, title: focus.course.title, ...courseProgress(focus.course, progress) } : null,
      last14,
      sessions14: last14.filter(Boolean).length,
      // A nota conta dias corridos: com rotina, ela cobraria os dias livres.
      streakNote: day.source === "routine" ? null : streakNote(last14, language),
      trail: focus && trail && trail.mapped !== "none" && nextNode ? { courseId: focus.course.id, courseTitle: focus.course.title, label: nextNode.label } : null,
    },
    nextReview: nextReviewDay(shown, today, session?.date === today),
    nextStep: step,
    studyDay: day,
    // Duas perguntas de fechamento ao mesmo tempo seriam cobrança: a da semana espera a do teste.
    weekClosing: closing && revision !== null && step?.now.kind !== "close_trial"
      ? { ...closing, revision, ...learningChanges({ assessments, promptOf, from: closing.week, to: addDays(closing.week, 6) }) }
      : null,
    openRequest: conversation && !deps.answering?.() ? openRequest(conversation, today) : null,
    ungraded: gradable(waiting, cards),
    ...(minutes === undefined ? {} : { shortStep: shortStep(stepInput, minutes) }),
  };
}
