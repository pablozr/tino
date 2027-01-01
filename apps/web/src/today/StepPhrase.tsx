import type { LessonRef, NextStepItem, OverviewCourse } from "@tino/core";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { todayMessages } from "./messages.ts";
import type { reasonText } from "./next-step.ts";

/** " 03" para "03-consenso"; nada quando o nome da aula não começa por número. */
function lessonNumber({ lessonId }: LessonRef): string {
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

/** O que fazer, em uma frase: "Revisar 6 cartões de Filas", "Começar a aula 03: Consenso". */
export function StepPhrase({ step, courses }: { step: NextStepItem | Parameters<typeof reasonText>[0]; courses: OverviewCourse[] }) {
  const text = todayMessages[useLanguage()];
  if (step.kind === "choose_direction") return text.chooseNext;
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
