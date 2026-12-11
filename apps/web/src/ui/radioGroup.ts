import type { KeyboardEvent } from "react";

/**
 * Grupo de rádio com foco móvel: só a opção marcada (ou a primeira) fica no Tab, e as setas, Home e End
 * movem e marcam, como o leitor de tela promete para `role="radiogroup"`. Opções numeradas de 1 a `count`.
 */
export function radioStep(key: string, current: number | undefined, count: number): number | null {
  if (count < 1) return null;
  const at = current ?? 0;
  switch (key) {
    case "ArrowDown":
    case "ArrowRight":
      return at >= count ? 1 : at + 1;
    case "ArrowUp":
    case "ArrowLeft":
      return at <= 1 ? count : at - 1;
    case "Home":
      return 1;
    case "End":
      return count;
    default:
      return null;
  }
}

/** A opção que fica no Tab: a marcada ou, sem nenhuma, a primeira. */
export function radioTabIndex(number: number, picked: number | undefined) {
  return number === (picked ?? 1) ? 0 : -1;
}

/** Leva o foco para a opção `number` dentro do grupo. */
export function focusRadio(group: HTMLElement | null, number: number) {
  group?.querySelectorAll<HTMLElement>('[role="radio"]')[number - 1]?.focus();
}

/** keydown do grupo: marca a opção para onde a seta foi e leva o foco até ela. */
export function onRadioKeyDown(event: KeyboardEvent<HTMLElement>, current: number | undefined, count: number, pick: (number: number) => void) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const next = radioStep(event.key, current, count);
  if (next === null) return;
  event.preventDefault();
  pick(next);
  focusRadio(event.currentTarget, next);
}
