import { useEffect } from "react";

const textField = "input, textarea, select, [contenteditable='true']";

// `keys` são valores de KeyboardEvent.key. Atalhos com Ctrl, Alt ou Meta são ignorados.
export function useHotkey(keys: string[], handler: (event: KeyboardEvent) => void, inTextFields = false) {
  const joined = keys.join("|");
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (!joined.split("|").includes(event.key)) return;
      if (!inTextFields && event.target instanceof Element && event.target.matches(textField)) return;
      handler(event);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [joined, handler, inTextFields]);
}
