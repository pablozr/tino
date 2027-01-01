import { currentTheme, subscribeTheme } from "../../appearance/theme.ts";
import { mermaidSourceSchema } from "@tino/core/conversation/rich-block.schema.ts";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useMessages } from "../../language/language.ts";
import { tutorMessages } from "../messages.ts";
import { diagramAlt, mermaidText } from "./diagram-label.ts";
import { baseThemeVariables, forcedThemeVariables, lightThemeVariables, rgbToHex } from "./mermaid-theme.ts";
import { RichCard } from "./RichCard.tsx";
import { SvgImage } from "./SvgBlock.tsx";
import styles from "./rich.module.css";

let loading: Promise<typeof import("mermaid").default> | undefined;

function loadMermaid() {
  loading ??= import("mermaid").then(({ default: mermaid }) => mermaid);
  return loading;
}

// A configuração do mermaid é global: cada desenho a refaz com o tema do momento antes de desenhar.
function themeConfig(themeVariables: typeof baseThemeVariables) {
  return {
    startOnLoad: false,
    securityLevel: "strict" as const,
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    theme: "base" as const,
    fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    // A sombra padrão do mermaid é clara e aparece como um halo no tema escuro.
    themeVariables: { ...themeVariables, dropShadow: "none" },
  };
}

const forcedQuery = "(forced-colors: active)";
const darkQuery = "(prefers-color-scheme: dark)";

// Fora do alto contraste, o tema do app; no modo forçado, escuro ou claro. Trocar redesenha.
type ColorMode = "dark" | "light" | "forced-dark" | "forced-light";

function colorMode(): ColorMode {
  const media = globalThis.matchMedia;
  if (!media?.(forcedQuery).matches) return currentTheme();
  return media(darkQuery).matches ? "forced-dark" : "forced-light";
}

function subscribeColorMode(onChange: () => void) {
  const queries = [forcedQuery, darkQuery].map((query) => globalThis.matchMedia?.(query)).filter((list) => list !== undefined);
  for (const list of queries) list.addEventListener("change", onChange);
  const unsubscribeTheme = subscribeTheme(onChange);
  return () => {
    unsubscribeTheme();
    for (const list of queries) list.removeEventListener("change", onChange);
  };
}

/** Lê a cor real de uma cor do sistema (`Canvas`, `CanvasText`) num span de prova; a imagem não enxerga essas cores. */
function systemColor(name: string, fallback: string): string {
  const probe = document.createElement("span");
  probe.style.color = name;
  probe.style.forcedColorAdjust = "none";
  document.body.append(probe);
  const hex = rgbToHex(getComputedStyle(probe).color);
  probe.remove();
  return hex ?? fallback;
}

function themeFor(mode: ColorMode): typeof baseThemeVariables {
  if (mode === "dark") return baseThemeVariables;
  if (mode === "light") return lightThemeVariables;
  const dark = mode === "forced-dark";
  return forcedThemeVariables({ canvas: systemColor("Canvas", dark ? "#000000" : "#ffffff"), text: systemColor("CanvasText", dark ? "#ffffff" : "#000000") });
}

type Drawing = { status: "loading" } | { status: "ready"; svg: string } | { status: "error" };

export function MermaidBlock({ source }: { source: string }) {
  const t = useMessages(tutorMessages).rich;
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const parsed = mermaidSourceSchema.safeParse(source);
  const mode = useSyncExternalStore(subscribeColorMode, colorMode, () => "dark" as const);
  const [drawing, setDrawing] = useState<Drawing>(parsed.success ? { status: "loading" } : { status: "error" });

  useEffect(() => {
    if (!parsed.success) return;
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => {
        mermaid.initialize(themeConfig(themeFor(mode)));
        return mermaid.render(id, parsed.data);
      })
      .then(({ svg }) => {
        // O mermaid entrega width="100%" e o tamanho real em style max-width; como imagem, 100% esticaria um diagrama
        // pequeno até a largura da aula. Com a largura real, o desenho só encolhe (max-width: 100%), nunca cresce.
        const natural = /style="max-width: ([\d.]+)px;?"/.exec(svg)?.[1];
        if (!cancelled) setDrawing({ status: "ready", svg: natural ? svg.replace('width="100%"', `width="${natural}"`) : svg });
      })
      .catch(() => {
        // no erro de sintaxe o mermaid deixa no <body> o contêiner temporário d<id> com a mensagem dele
        document.getElementById(`d${id}`)?.remove();
        if (!cancelled) setDrawing({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [id, parsed.success, parsed.data, mode]);

  return (
    <RichCard title={t.diagram} icon="board" copyText={source}>
      {drawing.status === "ready" ? (
        <SvgImage svg={drawing.svg} alt={diagramAlt(t.diagram, parsed.success ? mermaidText(parsed.data) : undefined)} />
      ) : drawing.status === "loading" ? (
        <p className={styles.waiting}>{t.drawingDiagram}</p>
      ) : (
        <>
          <p className={styles.warning}>{t.diagramError}</p>
          <pre className={styles.code}>{source}</pre>
        </>
      )}
    </RichCard>
  );
}
