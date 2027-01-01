import type { LessonStep } from "./lesson.types.ts";
import { optionOrder } from "./option-order.rules.ts";

/** Ordem na tela das opções de cada pergunta dos passos, pelo número original. A certa não pode ter lugar fixo. */
export function stepOptionOrders(steps: LessonStep[], seed: string) {
  const order = (question: string, options: { text: string }[], explanations: string[], key: string) =>
    optionOrder({ prompt: question, options: options.map((option) => option.text), rubric: { criteria: explanations } }, `${seed}#${key}`);
  const checkOrder = ({ question, options, why }: LessonStep["check"], key: string) =>
    order(question, options, [why, ...options.flatMap((option) => option.repair ?? [])], key);
  return Object.fromEntries(
    steps.map(({ id, prediction, text, check, secondCase }) => [
      id,
      {
        ...(prediction && { prediction: order(prediction.question, prediction.options, [text], `${id}/prediction`) }),
        check: checkOrder(check, `${id}/check`),
        second: checkOrder(secondCase, `${id}/second`),
      },
    ]),
  );
}
