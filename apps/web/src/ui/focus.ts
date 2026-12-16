/**
 * Para `ref` do que aparece no lugar do botão usado (ex.: a resposta depois de "Mostrar resposta"): o foco entra ali
 * em vez de cair no corpo da página. Como a função é sempre a mesma, o React só a chama quando o elemento aparece.
 * O elemento precisa de `tabIndex={-1}`.
 */
export function takeFocus(element: HTMLElement | null) {
  element?.focus();
}
