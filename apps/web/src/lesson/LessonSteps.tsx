import type { LessonResponse, LessonStep } from "@tino/core";
import { questionKey, stepPhase } from "@tino/core/lesson/step-answers.schema.ts";
import { routeHref } from "../app/routes.ts";
import { useMessages } from "../language/language.ts";
import { chatDraftKey, draftWith, keepDraft } from "../tutor/draftStore.ts";
import { Button } from "../ui/Button.tsx";
import { CodeText } from "../ui/CodeText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { scrollToAnchor } from "../ui/motion.ts";
import exerciseStyles from "./Exercise.module.css";
import { LessonBody } from "./LessonBody.tsx";
import styles from "./LessonSteps.module.css";
import { lessonMessages } from "./messages.ts";
import { stepAnchor } from "./outline.ts";
import { naturalOrder, StepQuestion } from "./StepQuestion.tsx";
import type { useStepProgress } from "./useStepProgress.ts";

type Move = ReturnType<typeof useStepProgress>["move"];
type StepProgress = ReturnType<typeof useStepProgress>["progress"];
type StepAnswers = StepProgress[string];

/** Os passos abertos da aula, um abaixo do outro: o que já passou continua na página para reler. */
export function LessonSteps({
  courseId,
  lessonId,
  steps,
  fragile: fragileSteps,
  orders,
  open,
  progress,
  onMove,
}: {
  courseId: string;
  lessonId: string;
  steps: LessonStep[];
  /** Os errados duas vezes que o aluno ainda não mostrou ter entendido. */
  fragile: LessonStep[];
  orders: LessonResponse["stepOrders"];
  open: number;
  progress: StepProgress;
  onMove: Move;
}) {
  const t = useMessages(lessonMessages);
  return steps.slice(0, open).map((step, index) => {
    const answers = progress[step.id] ?? {};
    const anchor = stepAnchor(step.id);
    const next = steps[index + 1];
    const phase = stepPhase(step, answers);
    const fragile = fragileSteps.includes(step);
    const order = orders?.[step.id];
    return (
      <section key={step.id} id={anchor} aria-labelledby={`${anchor}-titulo`} className={styles.step}>
        <header className={styles.heading}>
          <div className={styles.count}>
            <span>{t.steps.count(index + 1, steps.length)}</span>
            {fragile ? (
              <span className={styles.fragileTag}>
                <Icon name="partial" />
                {t.steps.fragileTag}
              </span>
            ) : null}
          </div>
          <h2 id={`${anchor}-titulo`} className={styles.title}>{step.title}</h2>
        </header>
        {step.prediction ? (
          <Prediction
            prediction={step.prediction}
            order={order?.prediction}
            answer={answers.prediction}
            onPick={(option) => onMove(step, answers, { kind: "predict", option }, `${anchor}-explicacao`)}
            onSkip={() => onMove(step, answers, { kind: "skipPrediction" }, `${anchor}-explicacao`)}
          />
        ) : null}
        {phase === "prediction" ? null : (
          <>
            <div id={`${anchor}-explicacao`} role="group" aria-label={t.steps.explanation} className={styles.appear}>
              <LessonBody explanation={step.text} />
            </div>
            <StepQuestion
              key={`checagem:${questionKey(step.check)}`}
              label={t.steps.check}
              question={step.check}
              order={order?.check}
              picked={answers.check}
              resultId={`${anchor}-resultado`}
              showCorrect={phase === "answered"}
              onAnswer={(option) => onMove(step, answers, { kind: "check", option }, `${anchor}-resultado`)}
            />
            {phase === "secondCase" || answers.second !== undefined ? (
              <StepQuestion
                key={`segundo:${questionKey(step.secondCase)}`}
                label={t.steps.secondCase}
                question={step.secondCase}
                order={order?.second}
                picked={answers.second}
                resultId={`${anchor}-resultado-2`}
                showCorrect
                showWhy
                onAnswer={(option) => onMove(step, answers, { kind: "second", option }, `${anchor}-resultado-2`)}
              />
            ) : null}
            {fragile ? (
              <p className={styles.fragile}>
                {t.steps.fragileNote}{" "}
                <a
                  href={routeHref({ screen: "study", courseId, lesson: lessonId })}
                  onClick={() => keepDraft(chatDraftKey(courseId), draftWith(chatDraftKey(courseId), t.steps.talkDraft(step.title)))}
                >
                  {t.steps.talk}
                </a>
              </p>
            ) : null}
            {phase === "answered" && !answers.done ? (
              <div>
                <Button variant="primary" onClick={() => onMove(step, answers, { kind: "continue" }, next ? stepAnchor(next.id) : "exemplo")}>
                  {t.steps.next}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </section>
    );
  });
}

/** Junto do exercício: as partes que ficaram para rever, cada uma levando até ela. */
export function FragileSteps({ fragile, answered }: { fragile: LessonStep[]; answered: boolean }) {
  const t = useMessages(lessonMessages);
  if (fragile.length === 0) return null;
  return (
    <p className={styles.review}>
      <span>{answered ? t.steps.toRevisit : t.steps.revisitFirst}</span>
      {fragile.map((step) => (
        <button key={step.id} type="button" className={styles.reviewLink} onClick={() => scrollToAnchor(stepAnchor(step.id))}>
          {step.title}
        </button>
      ))}
    </p>
  );
}

/** Palpite não é nota: um clique abre a explicação, e é ela que responde. Por isso nada aqui diz certo ou errado. */
function Prediction({
  prediction,
  order = naturalOrder,
  answer,
  onPick,
  onSkip,
}: {
  prediction: NonNullable<LessonStep["prediction"]>;
  order: number[] | undefined;
  answer: StepAnswers["prediction"];
  onPick: (option: number) => void;
  onSkip: () => void;
}) {
  const t = useMessages(lessonMessages);
  return (
    <div className={styles.block}>
      <div className={styles.label}>
        <Icon name="think" />
        {t.steps.prediction}
      </div>
      <h3 className={styles.question}><CodeText>{prediction.question}</CodeText></h3>
      {answer === "skipped" ? null : (
        <div role="group" aria-label={t.steps.predictionOptions} className={exerciseStyles.options}>
          {order.map((number) => (
            <button key={number} type="button" disabled={answer !== undefined} className={exerciseStyles.option} onClick={() => onPick(number)}>
              <Icon name={answer === number ? "circleDot" : "circle"} />
              <span className={exerciseStyles.optionLabel}><CodeText>{prediction.options[number - 1]?.text ?? ""}</CodeText></span>
              {answer === number ? <span className={exerciseStyles.tag}>{t.steps.yourGuess}</span> : null}
            </button>
          ))}
        </div>
      )}
      {answer === undefined ? (
        <div>
          <Button onClick={onSkip}>{t.steps.readOn}</Button>
        </div>
      ) : null}
    </div>
  );
}
