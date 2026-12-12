import { useId } from "react";

/**
 * Símbolo do tino, "Retoma" (card 278): livro com a fita marcando onde a pessoa parou. É o desenho de
 * `brand/tino-retoma-micro.svg`, a versão para 16 e 24 px, com as cores fixas do arquivo (todas da paleta).
 * Decorativo: o nome "Tino" sempre vem em texto ao lado, então o leitor de tela não ouve a marca.
 * Os ids dos degradês usam `useId`, porque a marca aparece mais de uma vez na página (lateral e conversa).
 */
export function BrandMark({ className }: { className?: string }) {
  const id = useId().replace(/[^\w-]/g, "");
  const capa = `${id}-capa`;
  const lombada = `${id}-lombada`;
  return (
    <svg viewBox="0 0 160 160" width="16" height="16" aria-hidden="true" focusable="false" className={className} data-brand="tino">
      <defs>
        <linearGradient id={capa} gradientUnits="userSpaceOnUse" x1="54" y1="24" x2="111" y2="124">
          <stop offset="0" stopColor="#E0A47C" />
          <stop offset="0.5" stopColor="#D4895A" />
          <stop offset="1" stopColor="#8A5536" />
        </linearGradient>
        <linearGradient id={lombada} gradientUnits="userSpaceOnUse" x1="20" y1="37" x2="53" y2="100">
          <stop offset="0" stopColor="#8A5536" />
          <stop offset="0.5" stopColor="#6B4430" />
          <stop offset="1" stopColor="#3A312A" />
        </linearGradient>
      </defs>
      <path fill={`url(#${lombada})`} d="M20 65L140 65V128Q140 135 130 136L45 150Q20 153 20 130Z" />
      <path fill="#EDE7DF" d="M45 111L132 99V125L45 139Q30 141 30 128Q30 113 45 111Z" />
      <path fill={`url(#${capa})`} d="M20 45Q20 21 45 18L72 14.55V22L108 18V10L131 7Q140 6 140 16V90Q140 99 132 100L45 114Q27 117 20 130Z" />
      <path fill="#1C1916" d="M70 14.7L110 9.6V81L90 62L70 87Z" />
    </svg>
  );
}
