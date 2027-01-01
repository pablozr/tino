import type { PublicLesson, Rubric } from "./lesson.types.ts";

// Os padrões rodam no texto sem acento (NFKD), em que "2ª" vira "2a" e "nº" vira "no".
const NOUN = "(?:opc(?:ao|oes)|alternativas?|respostas?|letras?|ite(?:m|ns)|options?|choices?|answers?|letters?|items?)";
const ORDINAL = "(?:primeir[oa]s?|segund[oa]s?|terceir[oa]s?|quart[oa]s?|quint[oa]s?|sext[oa]s?|ultim[oa]s?|penultim[oa]s?|[1-6](?:a|o|st|nd|rd|th)|first|second|third|fourth|fifth|sixth|last)";

/**
 * Texto que só faz sentido com as opções na ordem em que foram escritas. Na dúvida, conta como citação:
 * deixar de embaralhar custa pouco; explicar "a primeira" com as opções trocadas ensina errado.
 */
const CITES_ORDER = [
  new RegExp(`\\b${NOUN}\\s+(?:n(?:o|umero|umber)?\\.?\\s*)?[1-6]\\b`, "i"),
  new RegExp(`\\b${ORDINAL}\\s+${NOUN}\\b`, "i"),
  new RegExp(`\\b${NOUN}\\s+(?:${ORDINAL}|anterior(?:es)?|seguintes?|acima|abaixo|de cima|de baixo|above|below)\\b`, "i"),
  // "a primeira", "as duas últimas", "the last one": sem o nome, pode ser a opção.
  /\b(?:a|as|na|nas|da|das|pela|pelas)\s+(?:duas\s+|tres\s+)?(?:primeiras?|segundas?|terceiras?|quartas?|quintas?|sextas?|ultimas?|penultimas?|[1-6]a)\b/i,
  /\bthe\s+(?:first|second|third|fourth|fifth|sixth|last)\b/i,
  /(?:^|[.!?:;]\s+)as?\s+[1-6]\b/i,
];
// Letra solta só vale maiúscula ou entre parênteses: "a opção e o porquê" não cita a opção E.
const CITES_LETTER = new RegExp(`\\b${NOUN.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`)}\\s+(?:[A-F]\\b|\\([a-fA-F]\\))`);

/** Opção escrita para o lugar em que está: numerada à mão, "nenhuma das anteriores", "ambas". */
const TIED_TO_PLACE = [
  /^\s*(?:\(?[1-6a-f]\)|[1-6a-f][.:])\s/i,
  /\b(?:anteriores|acima|abaixo|above|below)\b/i,
  /^(?:todas|todos|nenhuma|nenhum|ambas|ambos|as duas|os dois|as tres|os tres|all|none|both|neither)(?:\s+(?:delas|deles|dessas|desses|estao?|sao|of|them|these|those|are|is|corretas?|corretos?|certas?|certos?|correct|right))*[.!]?$/i,
];

/** Gerador pequeno e determinístico (FNV-1a e mulberry32): a mesma semente dá sempre a mesma sequência. */
function seededRandom(seed: string): () => number {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0)!, 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ordem em que as opções aparecem: cada posição traz o número ORIGINAL da opção, a partir de 1.
 * Gravar e corrigir usam sempre o original. Se algum texto depende da ordem, devolve a original.
 */
export function optionOrder(
  item: Pick<PublicLesson["exercise"], "prompt" | "context" | "answerLabel"> & { options: string[]; rubric: Rubric },
  seed: string,
): number[] {
  const order = item.options.map((_, index) => index + 1);
  const { criteria, explanation = "", misconceptions = [] } = item.rubric;
  const plain = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "");
  const options = item.options.map(plain);
  const texts = [item.prompt, item.context ?? "", item.answerLabel ?? "", explanation, ...criteria, ...misconceptions.map((m) => m.label)].map(plain);
  if ([...texts, ...options].some((text) => CITES_LETTER.test(text) || CITES_ORDER.some((pattern) => pattern.test(text)))) return order;
  if (options.some((option) => TIED_TO_PLACE.some((pattern) => pattern.test(option)))) return order;

  const random = seededRandom(seed);
  for (let last = order.length - 1; last > 0; last--) {
    const pick = Math.floor(random() * (last + 1));
    [order[last], order[pick]] = [order[pick]!, order[last]!];
  }
  return order;
}
