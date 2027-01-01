import { useSyncExternalStore } from "react";
import { BrandMark } from "../ui/BrandMark.tsx";
import styles from "./WindowBar.module.css";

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

// Só a marca: o título de cada tela está grande na página. A faixa não contém controles.
export function WindowBar() {
  return (
    <div className={styles.bar} aria-hidden="true">
      <span className={styles.brand}><BrandMark />Tino</span>
    </div>
  );
}
