const SCALES: [RegExp, number][] = [
  [/^\s?(?:mil|k|thousand)(?![\p{L}\d])/iu, 1e3],
  [/^\s?(?:milhão|milhões|million)(?![\p{L}\d])/iu, 1e6],
  [/^\s?(?:bilhão|bilhões|billion)(?![\p{L}\d])/iu, 1e9],
];

/** `49,000`, `49.000`, `49 mil` e `49k` viram 49000; `2,76` e `2.76` viram 2.76. */
function numbersIn(text: string): { raw: string; value: number; percent: boolean }[] {
  return [...text.matchAll(/\d+(?:[.,]\d+)*/g)].map((match) => {
    const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(match[0]);
    const digits = Number(grouped ? match[0].replace(/[.,]/g, "") : match[0].replace(",", "."));
    const after = text.slice(match.index + match[0].length);
    const scale = SCALES.find(([unit]) => unit.test(after))?.[1] ?? 1;
    return { raw: match[0], value: digits * scale, percent: /^\s?%/.test(after) };
  });
}

/**
 * Números do texto que não aparecem no que as páginas devolveram. Ficam de fora os menores que 10 sem `%`, que quase
 * sempre são contagem de itens do próprio texto, e os anos. Não prova que a página sustenta a frase; só barra número inventado.
 */
export function unsupportedNumbers(text: string, pages: readonly string[], only: "all" | "percent" = "all"): string[] {
  const seen = new Set(pages.flatMap(numbersIn).map(({ value }) => value));
  return numbersIn(text)
    .filter(({ value, percent }) => percent || (only === "all" && value >= 10 && !(Number.isInteger(value) && value >= 1900 && value <= 2100)))
    .filter(({ value }) => !seen.has(value))
    .map(({ raw, percent }) => (percent ? `${raw}%` : raw));
}
