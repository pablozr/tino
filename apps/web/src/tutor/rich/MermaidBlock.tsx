import { mermaidSourceSchema } from "@tino/core/conversation/rich-block.schema.ts";
import { useEffect, useId, useState } from "react";
import { diagramAlt, mermaidText } from "./diagram-label.ts";
import { RichCard } from "./RichCard.tsx";
import { SvgImage } from "./SvgBlock.tsx";
import styles from "./rich.module.css";

let loading: Promise<typeof import("mermaid").default> | undefined;

function loadMermaid() {
  loading ??= import("mermaid").then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      htmlLabels: false,
      flowchart: { htmlLabels: false },
      theme: "base",
      fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
      themeVariables: {
        darkMode: true,
        background: "#171412",
        primaryColor: "#2A1B14",
        primaryTextColor: "#EDE7DF",
        primaryBorderColor: "#D4895A",
        lineColor: "#9A8E81",
        secondaryColor: "#1F1B18",
        tertiaryColor: "#12100E",
        textColor: "#C9C0B4",
      },
    });
    return mermaid;
  });
  return loading;
}

type Drawing = { status: "loading" } | { status: "ready"; svg: string } | { status: "error" };

export function MermaidBlock({ source }: { source: string }) {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const parsed = mermaidSourceSchema.safeParse(source);
  const [drawing, setDrawing] = useState<Drawing>(parsed.success ? { status: "loading" } : { status: "error" });

  useEffect(() => {
    if (!parsed.success) return;
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => mermaid.render(id, parsed.data))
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
  }, [id, parsed.success, parsed.data]);

  return (
    <RichCard title="Diagrama" icon="board" copyText={source}>
      {drawing.status === "ready" ? (
        <SvgImage svg={drawing.svg} alt={diagramAlt("Diagrama", parsed.success ? mermaidText(parsed.data) : undefined)} />
      ) : drawing.status === "loading" ? (
        <p className={styles.waiting}>Desenhando diagrama…</p>
      ) : (
        <>
          <p className={styles.warning}>Não foi possível desenhar o diagrama</p>
          <pre className={styles.code}>{source}</pre>
        </>
      )}
    </RichCard>
  );
}
