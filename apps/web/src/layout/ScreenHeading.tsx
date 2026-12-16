import { type ReactNode, useRef } from "react";
import { useScreenHeading } from "./heading.ts";

/** O h1 da tela: dá o nome da janela e recebe o foco depois de uma troca de tela. `children` desenha o título em partes, quando elas têm idiomas diferentes. */
export function ScreenHeading({
  title,
  className,
  lang,
  children,
}: {
  title: string;
  className?: string | undefined;
  lang?: string | undefined;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useScreenHeading(title, heading);
  return (
    <h1 ref={heading} tabIndex={-1} className={className} lang={lang}>
      {children ?? title}
    </h1>
  );
}
