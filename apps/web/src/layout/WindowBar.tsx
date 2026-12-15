import { useSyncExternalStore } from "react";
import type { parseRoute } from "../app/routes.ts";
import { useLanguage, useMessages } from "../language/language.ts";
import { formatLongDate } from "../today/format.ts";
import { BrandMark } from "../ui/BrandMark.tsx";
import { layoutMessages } from "./messages.ts";
import styles from "./WindowBar.module.css";

type Screen = ReturnType<typeof parseRoute>["screen"];

function overlay() {
  return (navigator as Navigator & { windowControlsOverlay?: EventTarget & { visible: boolean } }).windowControlsOverlay;
}

function subscribe(update: () => void) {
  const controls = overlay();
  controls?.addEventListener("geometrychange", update);
  return () => controls?.removeEventListener("geometrychange", update);
}

export function useWindowBar() {
  return useSyncExternalStore(subscribe, () => overlay()?.visible ?? false, () => false);
}

// O h1 original fica no painel para o foco e o leitor de tela. A faixa não contém controles.
export function WindowBar({ screen }: { screen: Screen }) {
  const language = useLanguage();
  const { screens } = useMessages(layoutMessages);
  return (
    <div className={styles.bar} aria-hidden="true">
      <span className={styles.brand}><BrandMark />Tino</span>
      <span className={styles.title}>{screens[screen]}</span>
      {screen === "today" ? <span className={styles.date}>{formatLongDate(new Date(), language)}</span> : null}
    </div>
  );
}
