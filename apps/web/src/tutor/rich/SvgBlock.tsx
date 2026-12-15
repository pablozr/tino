import { svgSourceSchema } from "@tino/core/conversation/rich-block.schema.ts";
import { useMessages } from "../../language/language.ts";
import { tutorMessages } from "../messages.ts";
import { diagramAlt, svgText } from "./diagram-label.ts";
import { RichCard } from "./RichCard.tsx";
import styles from "./rich.module.css";

export function SvgImage({ svg, alt }: { svg: string; alt: string }) {
  return <img className={styles.image} alt={alt} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />;
}

export function SvgBlock({ source }: { source: string }) {
  const t = useMessages(tutorMessages).rich;
  const parsed = svgSourceSchema.safeParse(source);
  if (!parsed.success) {
    return (
      <RichCard title={t.illustration} icon="note" copyText={source}>
        <p className={styles.warning}>{t.invalidSvg}</p>
        <pre className={styles.code}>{source}</pre>
      </RichCard>
    );
  }
  // Como imagem, o svg não herda a fonte da página: sem font-family próprio, o texto cairia numa fonte serifada.
  const svg = parsed.data
    .replace(/^<svg(?![^>]*\bxmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"')
    .replace(/^<svg(?![^>]*\bfont-family=)/, `<svg font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"`);
  return (
    <RichCard title={t.illustration} icon="note" copyText={source}>
      <SvgImage svg={svg} alt={diagramAlt(t.illustration, svgText(svg))} />
    </RichCard>
  );
}
