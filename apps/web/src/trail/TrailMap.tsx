import type { Trail, TrailNode, TrailNodeState, TrailUnit } from "@tino/core";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { useLanguage } from "../language/language.ts";
import { trailMessages } from "./messages.ts";
import { layoutTrail } from "./trail-layout.ts";
import styles from "./TrailMap.module.css";

const none = { fill: "none" } as const;
const stroked = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const edgeStyle = {
  locked: { stroke: "var(--border-strong)", strokeDasharray: "1 10" },
  firm: { stroke: "var(--ok)", strokeOpacity: 0.5 },
  open: { stroke: "var(--accent)", strokeOpacity: 0.55 },
  muted: { stroke: "var(--border-strong)" },
} as const;

const bandStyle = {
  firm: { fill: "var(--ok)", stroke: "none", ink: "var(--on-accent)" },
  next: { fill: "var(--accent)", stroke: "none", ink: "var(--on-accent)" },
  neutral: { fill: "var(--active)", stroke: "var(--border-strong)", ink: "var(--text-body)" },
} as const;

const solid = {
  firme: { face: "var(--ok)", shadow: "var(--node-ok-shadow)" },
  fragil: { face: "var(--partial)", shadow: "var(--node-partial-shadow)" },
  next: { face: "var(--accent)", shadow: "var(--node-accent-shadow)" },
} as const;

function Highlight() {
  return <ellipse cy={-13} rx={15} ry={5} style={{ fill: "#fff", opacity: 0.2 }} />;
}

function Glyph({ state, next }: { state: TrailNodeState; next: boolean }) {
  if (next) return <path d="M-4-7.5L8 0-4 7.5z" style={{ fill: "var(--on-accent)", stroke: "var(--on-accent)", strokeWidth: 2, strokeLinejoin: "round" }} />;
  if (state === "firme") return <path d="M-7 0l4.5 4.5L8-6" style={{ ...stroked, stroke: "var(--on-accent)", strokeWidth: 3.2 }} />;
  if (state === "fragil") return <path d="M7 1A7 7 0 1 1 4.5-5.4M5-10v5h-5" style={{ ...stroked, stroke: "var(--on-accent)", strokeWidth: 2.8 }} />;
  if (state === "trancado") {
    return (
      <>
        <rect x={-6.5} y={-1.5} width={13} height={10} rx={2} style={{ fill: "var(--node-lock)" }} />
        <path d="M-4-1.5v-3a4 4 0 0 1 8 0v3" style={{ ...stroked, stroke: "var(--node-lock)", strokeWidth: 2.4 }} />
      </>
    );
  }
  return <path d="M0-5c-1.8-1.3-4.2-1.8-7.5-1.8v12c3.3 0 5.7.5 7.5 1.8 1.8-1.3 4.2-1.8 7.5-1.8v-12c-3.3 0-5.7.5-7.5 1.8zM0-5v12" style={{ ...stroked, stroke: "var(--accent)", strokeWidth: 2 }} />;
}

function Disc({ state, next }: { state: TrailNodeState; next: boolean }) {
  const kind = next ? "next" : state === "firme" || state === "fragil" ? state : null;
  const colors = kind ? solid[kind] : null;
  const shadow = colors?.shadow ?? "var(--canvas)";
  return (
    <>
      {next ? <circle r={39} style={{ ...none, stroke: "var(--accent)", strokeOpacity: 0.28, strokeWidth: 6 }} /> : null}
      <circle cy={6} r={28} style={{ fill: shadow }} />
      {colors ? (
        <circle className={styles.face} r={28} style={{ fill: colors.face }} />
      ) : state === "trancado" ? (
        <circle className={styles.face} r={28} style={{ fill: "var(--border)" }} />
      ) : (
        <circle className={styles.face} r={27} style={{ fill: "var(--surface-2)", stroke: "var(--accent)", strokeWidth: 2.5 }} />
      )}
      {colors ? <Highlight /> : null}
      {state === "andamento" && !next ? (
        <circle r={34} style={{ ...none, stroke: "var(--accent)", strokeOpacity: 0.6, strokeWidth: 2.5 }} />
      ) : null}
      <Glyph state={state} next={next} />
      <circle className={styles.focusRing} r={focusRingRadius(state, next)} style={{ ...none, stroke: "var(--accent)", strokeWidth: 2 }} />
    </>
  );
}

// Keyboard focus ring, drawn 4px outside the outermost ring of the node.
function focusRingRadius(state: TrailNodeState, next: boolean): number {
  if (next) return 47;
  if (state === "andamento") return 40;
  return 33;
}

function Balloon({ label }: { label: string }) {
  return (
    <g transform="translate(0 -72)">
      <rect x={-40} y={-14} width={80} height={26} rx={8} style={{ fill: "var(--text)" }} />
      <path d="M-6 11L0 18 6 11z" style={{ fill: "var(--text)" }} />
      <text y={4} className={styles.balloon} style={{ fill: "var(--on-accent)" }}>
        {label}
      </text>
    </g>
  );
}

function inkFor(state: TrailNodeState, next: boolean): string {
  if (next) return "var(--text)";
  if (state === "fragil") return "var(--partial)";
  // --icon-tertiary daria 4,48:1 no painel, abaixo de 4,5:1 para texto; --text-secondary dá 5,6:1.
  if (state === "trancado") return "var(--text-secondary)";
  return "var(--text-body)";
}

type NamePart = { text: string; lang?: string | undefined };

/**
 * O nome lido em partes: o título fica com o idioma do conteúdo e o resto com o da interface. Não é desenhado;
 * quem usa aponta para as partes com `aria-labelledby={nameIds(id, partes)}`.
 */
function SpokenName({ id, parts }: { id: string; parts: NamePart[] }) {
  return parts.map((part, index) => (
    <text key={index} id={`${id}-${index}`} display="none" lang={part.lang}>
      {part.text}
    </text>
  ));
}

function nameIds(id: string, parts: NamePart[]): string {
  return parts.map((_, index) => `${id}-${index}`).join(" ");
}

export function TrailMap({
  trail,
  hrefFor,
  onLocked,
}: {
  trail: Trail;
  hrefFor: (node: TrailNode, unit: TrailUnit) => string | null;
  onLocked: (node: TrailNode) => void;
}) {
  const language = useLanguage();
  const text = trailMessages[language];
  const layout = layoutTrail(trail, language);
  const { lang } = useContentTags();
  const baseId = useId();
  const trailName = [{ text: text.trailOf }, { text: trail.title, lang: lang(trail.title) }];
  const nextRef = useRef<SVGGElement>(null);
  useEffect(() => {
    nextRef.current?.scrollIntoView({ block: "center" });
  }, [trail.courseId]);
  return (
    <div className={styles.column}>
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className={styles.svg} role="group" aria-labelledby={nameIds(baseId, trailName)}>
        <SpokenName id={baseId} parts={trailName} />
        <g style={{ ...none, strokeWidth: 4, strokeLinecap: "round" }}>
          {layout.edges.map((edge) => (
            <path key={edge.key} d={edge.d} style={edgeStyle[edge.kind]} />
          ))}
        </g>
        {layout.bands.map((band) => {
          const look = bandStyle[band.tone];
          const muted = band.tone === "neutral";
          const bandId = `${baseId}-u${band.index}`;
          const name = [
            { text: text.unit(band.index + 1) },
            { text: `${band.title},`, lang: lang(band.title) },
            { text: text.unitFirm(band.firmCount, band.total) },
          ];
          // Cada unidade é um grupo com nome completo; a faixa desenhada (título encurtado) fica fora da leitura.
          return (
            <g key={band.lessonId} role="group" aria-labelledby={nameIds(bandId, name)}>
              <SpokenName id={bandId} parts={name} />
              <g aria-hidden="true">
                <title lang={lang(band.title)}>{band.title}</title>
                <rect x={16} y={band.y} width={328} height={56} rx={12} style={{ fill: look.fill, stroke: look.stroke }} />
                <text x={32} y={band.y + 22} className={styles.eyebrow} style={{ fill: muted ? "var(--text-secondary)" : look.ink, opacity: muted ? 1 : 0.65 }}>
                  {text.unitEyebrow} {band.index + 1}
                </text>
                <text x={32} y={band.y + 42} className={styles.bandTitle} lang={lang(band.title)} style={{ fill: look.ink }}>
                  {band.shortTitle}
                </text>
                <text x={328} y={band.y + 33} className={styles.bandCount} style={{ fill: muted ? "var(--text-secondary)" : look.ink, fontWeight: muted ? 400 : 600 }}>
                  {text.firmOf(band.firmCount, band.total)}
                </text>
              </g>
              {layout.nodes.filter((item) => item.unit.lessonId === band.lessonId).map(renderNode)}
            </g>
          );
        })}
      </svg>
    </div>
  );

  function renderNode({ node, unit, x, y, isNext, label, lines }: (typeof layout.nodes)[number]) {
    const nodeLang = lang(node.label);
    const nodeId = `${baseId}-n-${unit.lessonId}-${node.id}`;
    // O nome lido diz o estado que a cor e o ícone mostram, sempre depois de vírgula: o "·" do rótulo visível vira pausa estranha no Narrador.
    const state = node.state === "trancado" ? text.locked : text.nodeState(node.state, isNext);
    const name: NamePart[] = state === "" ? [{ text: node.label, lang: nodeLang }] : [{ text: `${node.label},`, lang: nodeLang }, { text: state }];
    const body: ReactNode = (
      <g ref={isNext ? nextRef : undefined}>
        <title lang={nodeLang}>{label}</title>
        <Disc state={node.state} next={isNext} />
        {isNext ? <Balloon label={text.balloon} /> : null}
        <text y={isNext ? 55 : 50} className={styles.label} lang={nodeLang} style={{ fill: inkFor(node.state, isNext), fontWeight: isNext ? 600 : 400 }}>
          {lines.map((line, i) => (
            <tspan key={i} x={0} dy={i === 0 ? 0 : 14}>
              {line}
            </tspan>
          ))}
        </text>
      </g>
    );
    if (node.state === "trancado") {
      return (
        <g
          key={node.id}
          transform={`translate(${x} ${y})`}
          role="button"
          tabIndex={0}
          aria-labelledby={nameIds(nodeId, name)}
          className={styles.locked}
          onClick={() => onLocked(node)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onLocked(node);
            }
          }}
        >
          <SpokenName id={nodeId} parts={name} />
          {body}
        </g>
      );
    }
    const href = hrefFor(node, unit);
    if (href === null) return <g key={node.id} transform={`translate(${x} ${y})`}>{body}</g>;
    return (
      <a key={node.id} href={href} className={styles.link} aria-labelledby={nameIds(nodeId, name)}>
        <SpokenName id={nodeId} parts={name} />
        <g transform={`translate(${x} ${y})`}>{body}</g>
      </a>
    );
  }
}
