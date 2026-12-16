import { useRef } from "react";
import { useScreenHeading } from "./heading.ts";

/** O h1 da tela: dá o nome da janela e recebe o foco depois de uma troca de tela. */
export function ScreenHeading({ title, className, lang }: { title: string; className?: string | undefined; lang?: string | undefined }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useScreenHeading(title, heading);
  return (
    <h1 ref={heading} tabIndex={-1} className={className} lang={lang}>
      {title}
    </h1>
  );
}
