import { useEffect } from "react";

const textField = "input, textarea, select, [contenteditable='true']";

// Enter e Espaço ativam o elemento com foco; um atalho da tela não pode tomar a tecla dele.
const activationKeys = ["Enter", " "];
const activatable =
  "a[href], button, summary, [role='button'], [role='link'], [role='radio'], [role='checkbox'], [role='switch'], [role='tab'], [role='menuitem'], [role='option']";

type HotkeyEvent = Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "metaKey" | "target">;

function targetMatches(target: EventTarget | null, selector: string) {
  const element = target as { matches?: (selector: string) => boolean } | null;
  return typeof element?.matches === "function" && element.matches(selector);
}

/** Diz se o atalho de `keys` deve tratar este keydown. */
export function hotkeyApplies(event: HotkeyEvent, keys: readonly string[], inTextFields: boolean) {
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  if (!keys.includes(event.key)) return false;
  if (!inTextFields && targetMatches(event.target, textField)) return false;
  if (activationKeys.includes(event.key) && targetMatches(event.target, activatable)) return false;
  return true;
}

// `keys` são valores de KeyboardEvent.key. Atalhos com Ctrl, Alt ou Meta são ignorados,
// e Enter ou Espaço com foco num botão, link ou controle ficam com o elemento.
export function useHotkey(keys: string[], handler: (event: KeyboardEvent) => void, inTextFields = false) {
  const joined = keys.join("|");
  useEffect(() => {
    const list = joined.split("|");
    function onKeyDown(event: KeyboardEvent) {
      if (hotkeyApplies(event, list, inTextFields)) handler(event);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [joined, handler, inTextFields]);
}
