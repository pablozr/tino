import type { LessonRef, NextStepItem, OverviewCourse } from "@tino/core";
import { directionMessages } from "../direction/messages.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { useLessonPart } from "../lesson/useLessonPart.ts";
import { todayMessages } from "./messages.ts";
import type { reasonText } from "./next-step.ts";

/** " 03" para "03-consenso"; nada quando o nome da aula não começa por número. */
export function lessonNumber({ lessonId }: LessonRef): string {
  const number = /^\d+(?=-)/.exec(lessonId)?.[0];
  return number ? ` ${number}` : "";
}

/** "Aula 03 pronta: Consenso": o começo é da interface e o título é conteúdo, cada um no seu idioma (card 364). */
export function LessonPhrase({ lead, lesson }: { lead: (number: string) => string; lesson: { lessonRef: LessonRef; title: string; courseTitle: string } }) {
  return (
    <>
      {lead(lessonNumber(lesson.lessonRef))} <span lang={contentLang(lesson.title, lesson.courseTitle)}>{lesson.title}</span>
    </>
  );
}

/** O que fazer, em uma frase: "Revisar 6 cartões de Filas", "Começar a aula 03: Consenso", "Continuar a aula 03, parte 2 de 4: Consenso". */
export function StepPhrase({ step, courses }: { step: NextStepItem | Parameters<typeof reasonText>[0]; courses: OverviewCourse[] }) {
  const language = useLanguage();
  const text = todayMessages[language];
  const part = useLessonPart(step.kind === "start_lesson" ? step.lessonRef : null);
  if (step.kind === "choose_direction") return text.chooseNext;
  if (step.kind === "close_trial") return <>{directionMessages[language].closing.title} <span lang={contentLang(step.trial.title)}>{step.trial.title}</span></>;
  if (step.kind === "start_lesson" && part?.started) {
    return <LessonPhrase lead={part.finished ? text.lessonStep.continue_lesson : (number) => text.continuePart(number, part.at, part.total)} lesson={step} />;
  }
  if (step.kind !== "review" && step.kind !== "continue_review") return <LessonPhrase lead={text.lessonStep[step.kind]} lesson={step} />;

  const cards = text.review(step.lessons.reduce((sum, lesson) => sum + lesson.cards, 0), step.kind === "continue_review");
  const [first] = step.lessons;
  if (!first || step.lessons.length > 1) return `${cards} ${text.reviewLessons(step.lessons.length)}`;
  // O passo só traz a referência; o título está na lista de estudos. Sem ele, a frase termina nos cartões.
  const course = courses.find((item) => item.id === first.lessonRef.courseId);
  const lesson = course?.lessons.find((item) => item.id === first.lessonRef.lessonId);
  if (!course || !lesson) return cards;
  return (
    <>
      {cards} {text.reviewFrom} <span lang={contentLang(lesson.title, lesson.summary, course.title)}>{lesson.title}</span>
    </>
  );
}
