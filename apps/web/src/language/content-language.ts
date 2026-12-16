import type { Language } from "@tino/core";
import { locales } from "./language.ts";

// Card 364: o conteudo do cofre e da conversa tem o proprio idioma, que nem sempre e o da interface.
// O idioma vem so do texto: nada novo vai para o disco.

// Palavras funcionais e formas que nao existem em ingles (ou que sao raras nele). Peso 1.
const ptStrong = new Set(
  (
    "aos ao das da dos em na nas nos num numa um uma uns umas pelo pela pelos pelas para com sem sobre entre ate apos desde contra " +
    "que qual quais quando onde porque pois mas mais tambem ja ainda sempre nunca cada todo toda todos todas outro outra outros outras " +
    "muito muita muitos muitas pouco pouca isso isto este esta estes estas esse essa esses essas aquele aquela aquilo ele ela eles elas " +
    "voce voces meu minha meus minhas seu sua seus suas nosso nossa nossos nossas quem cujo cuja nao sim entao assim depois antes durante " +
    "embora portanto porem contudo todavia apenas sou sao esta estao era eram foi foram tem tinham ha vai vao pode podem podia deve devem " +
    "fazer faz fez feito ver ler escrever escreve mostra mostrar explica explicar entender entende aprender aprende estudar estuda funciona funcionar " +
    "significa quer quero querer precisa precisar usar usa chama chamar fica ficar comeca terminar passa passar volta voltar leva levar traz trazer " +
    "diz dizer fala falar pergunta perguntar responde responder pense pensar veja olha olhar obrigado obrigada nada alguem ninguem " +
    "leu busca buscou escreveu grava envia gravou enviou recebe recebeu guarda guardou estudam"
  ).split(" "),
);

// Palavras de conteudo comuns em portugues que nao sao palavras inglesas. Peso 1.
const ptCommon = new Set(
  (
    "exemplo exemplos aula aulas curso cursos estudo estudos aluno aluna texto textos livro prova pergunta perguntas resposta respostas " +
    "exercicio exercicios revisao revisoes trilha quadro cofre problema problemas sistema sistemas fila filas escrita escritas leitura " +
    "dado dados valor valores parte partes ideia ideias conceito conceitos passo passos modo forma caso casos vez vezes dia dias noite semana " +
    "semanas hoje amanha ontem agora aqui ali longe perto bom boa bons boas otimo tudo algo lugar tempo momento primeira primeiro segunda segundo " +
    "terceira terceiro ultima ultimo mesma mesmo mesmos mesmas diferente diferentes grande grandes pequeno pequena novo nova certa certo errado " +
    "verdade ajuda ajudar duvida duvidas teste testes engenharia projeto projetos produto produtos rede redes servidor servidores cliente clientes " +
    "usuario usuarios processo processos dados memoria arquivo arquivos maquina maquinas programa programas codigo codigos tarefa tarefas regra regras " +
    "escolha escolhas mudanca mudancas pratica praticas teoria teorias tecnica tecnicas resultado resultados arquitetura assunto assuntos repetir mudar " +
    "data evento eventos fim prazo prazos plano planos professor professora professoras mesa papel grafo grafos diretriz diretrizes"
  ).split(" "),
);

// "e", "se" e "do" tambem aparecem em ingles, mas com menos frequencia; contam pouco.
const ptWeak = new Set(["e", "se", "do"]);

// Emprestimos e palavras que existem nos dois idiomas: neutros, nao pontuam para nenhum lado.
const neutral = new Set(
  (
    "marketing ranking briefing streaming shopping training meeting design feedback startup insight case login online offline site " +
    "app apps email upgrade download upload"
  ).split(" "),
);

// Palavras funcionais e verbos ingleses que nao sao palavras portuguesas. Peso 1.
const enStrong = new Set(
  (
    "the and of to in is are was were be been being it its this that these those with for from on at by or an not you your yours we our ours " +
    "they their theirs he she his her him have has had having does did done can could will would should shall may might must there here what when " +
    "where why how which who whom whose if then than but about into over after before between through under up down out off again more most some any " +
    "all each every both few many much other another such only own same too very just also still yet already always never often sometimes now today " +
    "yesterday tomorrow because while during without within along across behind beyond above below around against among until unless although though " +
    "however therefore maybe perhaps well get gets got make makes made take takes took give gives gave go goes went come comes came see sees saw know " +
    "knows knew think thinks thought want wants need needs use uses used using find finds found tell tells say says said ask asks asked work works " +
    "look looks looked help helps try tries tried call calls called keep keeps kept let lets write writes wrote written read reads run runs running " +
    "start starts started show shows showed shown explain explains explained choose chooses chose chosen put puts putting " +
    "isnt arent wasnt werent dont doesnt didnt cant couldnt wont wouldnt shouldnt havent hasnt hadnt youre youve youll youd theyre theyve weve " +
    "thats whats theres heres wheres whos"
  ).split(" "),
);

// Palavras de conteudo comuns em ingles em cursos e mensagens que nao sao jargao tecnico usado em portugues. Peso 1.
const enCommon = new Set(
  (
    "system distributed network database algorithm function model memory file request response result value input output state event example question " +
    "answer lesson course review exercise summary introduction architecture consistency explanation write read search choose start explain " +
    "code board plan map path concept problem process thread message queue card note today tomorrow yesterday"
  ).split(" "),
);

// Jargao tecnico que aparece nos dois idiomas ("leader", "queue", "commit"). Peso 0,5: sozinho nao decide.
const enTech = new Set(
  (
    "leader leaders consensus replication correctness latency throughput availability partition cluster node nodes server client cache log commit stream " +
    "backpressure thread threads queue queues message messages write writes read reads code function functions"
  ).split(" "),
);

const ptDiacritic = /[ãõçáàâêôóíú]/;
const ptEAcute = /é/;
const ptMorph = /(ção|ções|são|sões|mente|dade|ência|ância|ário|ária|eiro|eira|inho|inha|aria|ura|ou|aram|eram|iram|ando|endo|ado|ada|ados|adas|ido|ida|idos|idas)$/;
const enMorph = /(tions?|sions?|ments?|nesses|ities|ous|ful|less|ables?|ibles?|ives?|ize|ise|ary|ory|enc(?:y|ies)|anc(?:y|ies)|log(?:y|ies)|graph(?:y|ies)|ships?|hoods?|wards?|wise|ture)$/;
const enEd = /ed$/;
const enIng = /ing$/;
const enLy = /ly$/;
const enPlural = /[bcdfghjklmnpqrstvwxyz]s$/;

const tokenPattern = /[\p{L}]+(?:['’][\p{L}]+)?/gu;

function scoreToken(raw: string, scores: { pt: number; en: number }) {
  // Siglas e nomes em MAIUSCULAS (SQL, API, Kafka) nao dizem o idioma da frase.
  if (raw.length >= 2 && raw === raw.toUpperCase()) return;
  const word = raw.toLowerCase().replace(/[’]/g, "'");
  const plain = word.replace(/'s$/, "").replace(/'/g, "");
  // Emprestimos e palavras compartilhadas pelos dois idiomas ficam de fora: nao puxam para nenhum lado.
  if (neutral.has(plain)) return;
  // Formas no plural simples ("sistemas", "lessons") valem como o singular.
  const stem = plain.length >= 4 && plain.endsWith("s") ? plain.slice(0, -1) : "";
  if (ptStrong.has(plain)) scores.pt += 1;
  else if (ptWeak.has(plain)) scores.pt += 0.5;
  else if (ptCommon.has(plain) || ptCommon.has(stem)) scores.pt += 1;
  if (enStrong.has(plain)) scores.en += 1;
  else if (enCommon.has(plain) || enCommon.has(stem)) scores.en += 1;
  else if (enTech.has(plain) || enTech.has(stem)) scores.en += 0.5;

  if (ptDiacritic.test(word)) scores.pt += 2;
  else if (ptEAcute.test(word)) scores.pt += 1;

  if (word.length >= 4 && ptMorph.test(word)) scores.pt += 0.5;
  if (word.length >= 6 && enMorph.test(word)) scores.en += 1;
  if (word.length >= 5 && enEd.test(word)) scores.en += 0.75;
  if (word.length >= 7 && enIng.test(word)) scores.en += 1;
  if (word.length >= 5 && enLy.test(word)) scores.en += 1;
  if (word.length >= 4 && enPlural.test(word) && !word.endsWith("ss")) scores.en += 0.5;
}

/** Tira blocos cercados e codigo inline: o codigo nao tem o idioma da prosa que o cerca. */
function stripCode(text: string): string {
  const kept: string[] = [];
  let fence = "";
  for (const line of text.split(/\r?\n/)) {
    if (fence) {
      if (line.trimStart().startsWith(fence)) fence = "";
      continue;
    }
    const open = /^\s*(```|~~~)/.exec(line);
    if (open?.[1]) {
      fence = open[1];
      continue;
    }
    kept.push(line);
  }
  return kept.join("\n").replace(/`+[^`\n]*`+/g, " ");
}

/**
 * Idioma do texto de conteudo: "pt", "en" ou undefined quando o texto e curto, e nome proprio, e termo tecnico
 * ou mistura os dois idiomas sem maioria clara. Na duvida, quem chama nao marca `lang` e o texto herda o da pagina.
 */
export function detectContentLanguage(text: string): Language | undefined {
  const scores = { pt: 0, en: 0 };
  for (const [token] of stripCode(text).matchAll(tokenPattern)) scoreToken(token, scores);
  if (scores.pt >= 1.5 && scores.pt - scores.en >= 1) return "pt";
  if (scores.en >= 1.5 && scores.en - scores.pt >= 1) return "en";
  return undefined;
}

/**
 * Idioma de um texto curto (um titulo) com pista do texto maior do mesmo curso, quando o titulo sozinho nao decide.
 * Se o titulo ja tem idioma proprio, a pista nao muda a resposta: um titulo em ingles num curso em portugues continua ingles.
 */
export function contentLanguage(text: string | null | undefined, ...hints: (string | null | undefined)[]): Language | undefined {
  const own = detectContentLanguage(text ?? "");
  if (own) return own;
  return detectContentLanguage([text, ...hints].filter(Boolean).join(" "));
}

// So trava o idioma do streaming quando ha texto suficiente para isso; um comeco de duas ou tres palavras ainda engana.
const STREAM_MIN_CHARS = 24;
const STREAM_MIN_WORDS = 4;

/**
 * Idioma de um texto que ainda esta chegando (streaming): o primeiro reconhecimento com texto suficiente fica fixo
 * ate o fim. Assim o texto cresce e pode ganhar mais pistas, mas o `lang` nao alterna enquanto chega.
 */
export function stickyContentLanguage(locked: Language | undefined, text: string): Language | undefined {
  if (locked) return locked;
  if (text.trim().length < STREAM_MIN_CHARS) return undefined;
  if ((text.match(/\p{L}+/gu)?.length ?? 0) < STREAM_MIN_WORDS) return undefined;
  return detectContentLanguage(text);
}

/** Tag para o atributo `lang`, ou undefined para deixar herdar o idioma da pagina. */
export function contentLang(text: string | null | undefined, ...hints: (string | null | undefined)[]): string | undefined {
  const language = contentLanguage(text, ...hints);
  return language ? locales[language] : undefined;
}
