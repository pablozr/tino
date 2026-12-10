# Migração para o ts-fsrs 6 — estudo

- **Data:** 2026-12-10
- **Status:** decidido pelo Pablo em 2026-12-10: não migrar agora. O estudo fica guardado (sem código de produção, sem ADR)
- **Origem:** card 45; o Dependabot abriu o [PR #5](https://github.com/pablozr/tino/pull/5) (`ts-fsrs` 5.4.2 → 6.0.1) e o `verify` falha nele
- **Dados:** só fictícios. Nenhum arquivo de `dados/` foi lido. Versões medidas: `ts-fsrs` 5.4.2 e 6.0.1 (com `@open-spaced-repetition/srs-kit` 1.0.1), Node 24.19.

## Resumo

**Recomendação: não migrar agora.** O PR #5 pode ser fechado e o Dependabot pode ignorar a major 6 até a decisão mudar.

- Mantendo o algoritmo atual (FSRS-6), a 6 dá **exatamente os mesmos intervalos**: o aluno não ganha nada. O custo é pequeno (3 pontos do código), mas real, e não compra nada visível.
- O ganho possível está no **FSRS-7**, que vem como padrão da 6 e muda bastante os intervalos (mais curtos depois de erro, mais longos depois de acerto), inclusive intervalos de **minutos**, que brigam com o desenho de sessão diária do [0018](../../adr/0018-fsrs-cartoes-e-avaliacoes.md). Não há dado do Pablo para dizer se o FSRS-7 serve melhor, e este estudo não leu `dados/`.
- Se o Pablo quiser a 6 mesmo assim (por exemplo, para sair da API síncrona obsoleta antes de ela sumir), o caminho seguro são **4 PRs pequenos** mantendo o FSRS-6 (seção 5).

## 1. O que o aluno ganha e perde na prática

| Cenário | Aluno vê |
|---|---|
| 6.0.1 com FSRS-6 (algoritmo de hoje) | Nada muda. Intervalos, retenção e domínio saem iguais (seção 2). |
| 6.0.1 com FSRS-7 (padrão da 6) | Muda a agenda inteira, como mostra a seção 2. |

Com o **FSRS-7** (como medido, `enableShortTerm: false`, sem fuzz, retenção 0,9):

- **Ganha:** menos revisões para quem acerta. Em 90 dias respondendo sempre Good, um cartão pede 3 revisões, contra 4 no FSRS-6, com intervalos maiores a cada passo (92 dias no terceiro, contra 57 no FSRS-6; 293 contra 196 no quarto). Quem responde Easy na primeira vez vê 54 dias onde hoje vê 8.
- **Perde (ou arrisca):** depois de Again o cartão volta em **minutos ou horas**, não no dia seguinte, nas sequências S4, S5 e S7 (intervalos de 0,00 a 0,05 dia). Não é regra geral: em S6 o Again devolve 3,39 dias. O 0018 desligou `enable_short_term` justamente para um cartão novo avaliado Good não vencer em 10 minutos numa sessão diária. No FSRS-7 isso volta por dentro do modelo: as notas da 6 dizem que "desligar os passos explícitos não desliga o traço rápido intrínseco do FSRS-7".
- **Hard** passa a ser bem mais curto: 0,6 dia no primeiro Hard (hoje 2).
- O FSRS-7 usa pesos padrão, não treinados com o histórico do Pablo, como o FSRS-6 de hoje. Nenhum dos dois foi otimizado para o uso do tino.
- Sem mudança perceptível: retenção estimada no dia do vencimento (0,900) e dois dias depois (0,898 a 0,899) é igual nas duas versões. Isso vale para a retenção medida com dias inteiros desde a última revisão, como o domínio de hoje faz (ver a opção B).

## 2. Quanto mudam os intervalos

Mesmas sequências fictícias nas duas versões. Cada resposta vem **no dia do vencimento** (o pior caso para comparar). Valores em dias até o próximo vencimento. A linha "5.4.2" é idêntica, número a número, às outras duas variantes da 6 com FSRS-6 (`fsrs()` legado e `DefaultScheduler({ version: 'FSRS-6' })`).

Legenda: A = Again, H = Hard, G = Good, E = Easy. Configuração dos dois lados como hoje em `review.rules.ts`: sem passos de minutos, sem fuzz, retenção 0,9.

| Sequência | Versão | #1 | #2 | #3 | #4 | #5 | #6 |
|---|---|--:|--:|--:|--:|--:|--:|
| S1 G G G G G G | 5.4.2 = 6.0.1 FSRS-6 | 3 | 14 | 57 | 196 | 586 | 1559 |
| | 6.0.1 FSRS-7 | 4,78 | 26,17 | 92,44 | 293,00 | 885,25 | 2609,42 |
| S2 E E E E E E | 5.4.2 = 6.0.1 FSRS-6 | 8 | 66 | 397 | 1875 | 7265 | 23933 |
| | 6.0.1 FSRS-7 | 53,87 | 234,22 | 870,68 | 3088,29 | 10722,63 | 36500 |
| S3 H H H H H H | 5.4.2 = 6.0.1 FSRS-6 | 2 | 4 | 9 | 15 | 23 | 32 |
| | 6.0.1 FSRS-7 | 0,60 | 1,91 | 3,05 | 4,34 | 5,85 | 7,66 |
| S4 A G G G G G | 5.4.2 = 6.0.1 FSRS-6 | 1 | 3 | 8 | 22 | 54 | 124 |
| | 6.0.1 FSRS-7 | 0,00 | 0,00 | 0,04 | 0,31 | 1,54 | 5,46 |
| S5 G G A G G G | 5.4.2 = 6.0.1 FSRS-6 | 3 | 14 | 2 | 5 | 13 | 29 |
| | 6.0.1 FSRS-7 | 4,78 | 26,17 | 0,05 | 0,76 | 2,37 | 5,11 |
| S6 E G H A G E | 5.4.2 = 6.0.1 FSRS-6 | 8 | 39 | 108 | 4 | 9 | 28 |
| | 6.0.1 FSRS-7 | 53,87 | 233,22 | 258,55 | 3,39 | 8,55 | 19,01 |
| S7 A A A A G G | 5.4.2 = 6.0.1 FSRS-6 | 1 | 1 | 1 | 1 | 3 | 3 |
| | 6.0.1 FSRS-7 | 0,00 | 0,00 | 0,00 | 0 | 0,00 | 0,00 |

Leitura:

- **FSRS-6 na 6.0.1 é o mesmo algoritmo.** Os números são iguais nas três variantes testadas em todas as sequências, e nos casos de retenção e de carga em 90 dias. Os testes atuais de `review.rules.test.ts` não deveriam mudar de valor.
- **FSRS-7 é outra agenda**, não um ajuste. O teto de 36500 dias (100 anos) aparece em S2, o que mostra que Easy repetido não é um caso realista: use S1 e S5 para dimensionar.
- O fuzz já está desligado no tino; a troca do gerador de números aleatórios da 6 (Alea por FNV-1a e Mulberry32) não afeta nada.

### Como repetir

O script (apêndice) fica **fora do repositório**, numa pasta temporária, com as duas versões instaladas lado a lado por apelido:

```bash
mkdir fsrs-study && cd fsrs-study
echo '{"name":"fsrs-study","private":true,"type":"module"}' > package.json
npm i fsrs5@npm:ts-fsrs@5.4.2 fsrs6@npm:ts-fsrs@6.0.1
# salve o script do apêndice como compare.mjs
node compare.mjs > results.md   # Node 24 ou mais novo
```

Para outra sequência, edite `SEQUENCES` (1 = Again, 2 = Hard, 3 = Good, 4 = Easy). Para outra retenção ou outros passos, edite `engines()`.

## 3. O `revisao.json` existente continua válido?

**Para o FSRS-6: sim, sem conversão de dados.** Medido: um cartão gravado hoje (formato de `fromFsrs`) lido pela 6.0.1 em FSRS-6 dá a mesma estabilidade (285,927…) e o mesmo vencimento na próxima resposta que a 5.4.2.

O que muda é só a forma do cartão na memória:

| Hoje (`revisao.json`) | 6.0.1 (`DefaultScheduler`) |
|---|---|
| `due` | `dueAt` |
| `lastReview` | `lastReviewAt` |
| `learningSteps` | `learningStep` |
| `elapsedDays` | removido |
| `state` 0 a 3 | `state` igual, mais `scheduleStatus` (`new`, `learning`, `review`) |
| (não existe) | `cardId` (a 6 usa para o fuzz; precisa existir) |

Essa tradução fica em `toFsrs`/`fromFsrs`, em `review.rules.ts`. O arquivo em disco não precisa mudar de formato, **com um cuidado**: `fsrsCardStateSchema` exige `elapsedDays` (inteiro, mínimo 0). Se um dia o código parar de gravar o campo, uma versão antiga do tino não leria o arquivo novo. Para poder voltar atrás, o schema deve primeiro aceitar a falta do campo (`.default(0)`, ainda na 5.4.2) e só depois o código para de gravá-lo.

**Para o FSRS-7: não.** O estado FSRS-6 não serve ao FSRS-7 (falta `stabilityFast`; a 6.0.1 recusa com "Expected FSRS7 memory state with finite stability, stabilityFast and difficulty"). A migração teria de **reproduzir o histórico**: o `log` de cada cartão já guarda `at` e `rating`, que bastam. Testado com dados fictícios: reproduzir um cartão de 4 revisões no FSRS-7 dá um estado diferente (estabilidade 46 contra 113) e outro vencimento. Detalhes para decidir antes:

- Os cartões **semeados sem nota** (`seedCards` com `firstScore === null`) têm `log` vazio, então reproduzir o log os trataria como novos. Aceitável, mas muda quando vencem.
- A reprodução mudaria todos os vencimentos de uma vez: um dia com muitos cartões vencidos ou nenhum. Seria preciso um limite de transição (o teto de 10 por dia já ajuda).
- Voltar atrás: copiar `revisao.json` para `revisao.fsrs6.json` antes da migração e restaurar a cópia. Sem a cópia, o `log` permite refazer o estado em FSRS-6 com o mesmo método.

## 4. Impacto da API assíncrona no core puro

Medido na 6.0.1: **só a criação é assíncrona.** `await DefaultScheduler(options)` devolve uma `Promise`; depois disso `newCard`, `review`, `preview` e `rollback` são **síncronos**. Então o fluxo de regra (`applyRating`, `seedCards`, `dueCards`) pode continuar síncrono, e a API assíncrona não contamina o `core` por si só.

O que sobra é onde criar o agendador. Hoje `review.rules.ts` cria `const scheduler = fsrs(...)` no nível do módulo. Opções:

| Opção | Mantém o algoritmo? | Custo no core |
|---|---|---|
| A. Continuar com o `fsrs()` legado da 6 (obsoleto, FSRS-6) | Sim, igual | Mínimo: 3 trocas de código. Depende de uma API marcada `@deprecated`; as notas não anunciam data de remoção. |
| B. `DefaultScheduler({ version: 'FSRS-6', enableShortTerm: false, enableFuzz: false })`, criado uma vez no `compose` do server e passado às funções | Sim, igual, desde que `cardRetention` passe os dias com `Math.floor` | `applyRating`, `cardRetention` e `seedCards` ganham um parâmetro; seus chamadores em `server` (`answer-card`, `grade-pending`, `complete-lesson`, `ensure-today`, `submit-exercise`) mudam, mais os testes. Nenhuma porta nova: é só um valor injetado. |
| C. `await` no nível do módulo do `core` | Sim, igual | Menor mudança no formato, mas deixa o módulo assíncrono para quem o importa, inclusive a web (que importa `@tino/core`). Não recomendo sem checar o build da web e o `check-purity`. |

Duas diferenças que o PR #5 mostra na compilação, e que valem nas opções A e B:

- `Card.elapsed_days` não existe (`review.rules.ts`, `fromFsrs` e `toFsrs`). Como o algoritmo calcula o tempo decorrido a partir de `last_review`, o campo era só informativo.
- `get_retrievability(card, now, false)` virou `retrievability(card, now)` e **devolve número** (já é o que o `cardRetention` quer). Na API nova (`DefaultScheduler`) o item `retrievability` das notas de versão **não existe** no objeto da 6.0.1; medi a retenção por `model.forgettingCurve(card, diasDesdeUltimaRevisao)`. **Os dias precisam ir como inteiro (`Math.floor`)**: com dias fracionados a retenção não bate com a da 5.4.2 (20 h depois de um Good: 0,954 contra 1; 30 h: 0,936 contra 0,947), o que mudaria o domínio do ADR 0020 e quebraria `packages/core/src/profile/profile-assessments.rules.test.ts` (linhas 56-57). Com `Math.floor` ficou igual em todos os pontos testados. A opção A já sai igual. Conferir de novo antes de implementar na opção B.
- `State` e `Rating` deixam de ser enums e viram objetos constantes. O código atual usa `State.New` e `s.state as State`; o primeiro funciona, o segundo precisa virar o tipo numérico.

Também entra `@open-spaced-repetition/srs-kit` (BSD-3-Clause, 1.0.1) como dependência transitiva, e o `ts-fsrs` passa a exigir Node 24 ou mais (o CI e o ambiente local já usam Node 24). Dependência nova direta no repo: nenhuma; mas o lockfile ganha um pacote.

## 5. Recomendação e custo em PRs pequenos

**Não migrar agora.** Razões:

1. Sem ganho visível no FSRS-6, e o ganho do FSRS-7 depende de dados que o estudo não tem e de uma decisão de produto (sessão diária com intervalos de minutos).
2. O `~5.4.2` já impede a subida automática (0018); o único custo de ficar é o PR #5 aberto, que o Dependabot recria a cada versão nova.
3. Adotar o FSRS-7 muda todos os vencimentos de uma vez. Dá para voltar atrás (seção de migração, com a cópia de `revisao.json`), mas o aluno já terá vivido uma agenda diferente.

**Quando revisitar:** se o 5.x parar de receber correção, se uma dependência passar a exigir a 6, ou se o Pablo quiser testar o FSRS-7 com os próprios dados de revisão (com um estudo próprio, em cópia da pasta, não em `dados/`).

**Se for migrar para a 6 mantendo o FSRS-6 (A ou B):**

| PR | O que faz | Reversível? |
|---|---|---|
| 1. `docs:` ADR novo (ver abaixo) | Registra a decisão. Só o Pablo aprova. | Sim |
| 2. `refactor(core):` ainda na 5.4.2 | `elapsedDays` passa a `.default(0)` no schema; `toFsrs` deixa de depender dele. Testes de leitura do arquivo antigo e do novo. | Sim |
| 3. `chore(deps):` 6.0.1 | Troca a versão, ajusta os 3 pontos de `review.rules.ts` (opção A) e fixa `~6.0.1`; os testes devem passar sem mudar os números. | Sim (voltar o pin) |
| 4. `refactor(core,server):` opcional | Opção B: agendador criado no `compose` e injetado. Só se a opção A incomodar. | Sim |

Cada PR é pequeno; os 3 primeiros dão uns poucos arquivos cada, e o 4 mexe em cerca de 8 arquivos entre código e testes.

**Se for adotar o FSRS-7 depois:** é um projeto separado, com PR de estudo próprio sobre dados reais (cópia), decisão de produto sobre intervalos de minutos, reprodução do histórico (seção 3) e novo `version` no `revisao.json`. Não está no escopo deste estudo.

### O que um ADR novo mudaria

Não foi criado nenhum ADR (decisão do Pablo). Se ele decidir migrar, o novo ADR (próximo número livre) **revisaria** o [0018](../../adr/0018-fsrs-cartoes-e-avaliacoes.md) e tocaria no [0020](../../adr/0020-dominio-revisao-e-padroes-de-erro.md):

- **0018, bullet "FSRS via `ts-fsrs`":** de "fixado em `~5.4.2`; a 6.0.1 trocou a API" para o pin novo, com o motivo e a opção escolhida (A ou B). Mantém "só `review.rules.ts` importa o pacote, nunca `*.schema.ts` nem a web".
- **0018, consequência "`ts-fsrs` 5.x amplia o protótipo de `Date` nos tipos":** deixa de valer (a 6 remove as extensões de `Date.prototype`).
- **0018, arquivos:** `elapsedDays` fica opcional em `revisao.json`.
- **0020, "domínio com esquecimento":** troca `get_retrievability` por `retrievability`; a regra (`média × min(1, retenção/0,9)`) não muda, desde que os dias entrem com `Math.floor` na opção B.
- **Novo:** o ADR diria expressamente que o modelo continua FSRS-6 e que FSRS-7 é decisão à parte.

Nada em 0005 (camadas) muda: o `core` continua sem disco, rede nem agente.

## Apêndice — script de comparação (fora do repo)

Dados 100% fictícios; salvar como `compare.mjs`.

```js
// Compara agendas do ts-fsrs 5.4.2 (config atual do tino) com a 6.0.1. Só dados fictícios.
// Uso: npm install && node compare.mjs   (Node 24)
import * as v5 from "fsrs5";
import * as v6 from "fsrs6";

const R = { Again: 1, Hard: 2, Good: 3, Easy: 4 };
const NAMES = Object.fromEntries(Object.entries(R).map(([k, v]) => [v, k[0]])); // A H G E
const START = new Date("2026-01-01T09:00:00Z");
const DAY = 86_400_000;
const SEQUENCES = {
  "S1 Good x6": [3, 3, 3, 3, 3, 3],
  "S2 Easy x6": [4, 4, 4, 4, 4, 4],
  "S3 Hard x6": [2, 2, 2, 2, 2, 2],
  "S4 Again, Good x5": [1, 3, 3, 3, 3, 3],
  "S5 Good, Good, Again, Good x3": [3, 3, 1, 3, 3, 3],
  "S6 Easy, Good, Hard, Again, Good, Easy": [4, 3, 2, 1, 3, 4],
  "S7 Again x4, Good x2": [1, 1, 1, 1, 3, 3],
};

// Cada motor devolve { newCard(now), review(card, rating, now) -> card, due(card) -> Date, retr(card, now) -> number|null }
async function engines() {
  const s5 = v5.fsrs(v5.generatorParameters({ enable_short_term: false, enable_fuzz: false }));
  const s6legacy = v6.fsrs(v6.generatorParameters({ enable_short_term: false, enable_fuzz: false }));
  const mk = async (version) => v6.DefaultScheduler({ version, enableShortTerm: false, enableFuzz: false });
  const d6 = await mk("FSRS-6");
  const d7 = await mk("FSRS-7");
  const legacy = (lib, s) => ({
    newCard: (now) => lib.createEmptyCard(now),
    review: (c, r, now) => s.next(c, now, r).card,
    due: (c) => c.due,
    retr: (c, now) => (c.state === 0 ? null : lib === v5 ? s.get_retrievability(c, now, false) : s.retrievability(c, now)),
  });
  const modern = (s) => ({
    newCard: (now) => s.newCard({ now }),
    review: (c, r, now) => s.review({ card: c, grade: r, now }).card,
    due: (c) => c.dueAt,
    retr: (c, now) => (c.state === 0 ? null : s.model.forgettingCurve(c, (now.getTime() - c.lastReviewAt.getTime()) / DAY)), // 6.0.1: DefaultScheduler não expõe retrievability
  });
  return {
    "5.4.2 fsrs() (atual)": legacy(v5, s5),
    "6.0.1 fsrs() legado": legacy(v6, s6legacy),
    "6.0.1 DefaultScheduler FSRS-6": modern(d6),
    "6.0.1 DefaultScheduler FSRS-7": modern(d7),
  };
}

function run(engine, seq) {
  let now = START;
  let card = engine.newCard(now);
  const out = [];
  for (const rating of seq) {
    card = engine.review(card, rating, now);
    const days = (engine.due(card).getTime() - now.getTime()) / DAY;
    out.push(days);
    now = engine.due(card); // revisa sempre no dia que vence
  }
  return out;
}

const fmt = (d) => (Number.isInteger(d) ? String(d) : d.toFixed(2));
const eng = await engines();
const names = Object.keys(eng);
for (const [label, seq] of Object.entries(SEQUENCES)) {
  console.log(`\n### ${label} (${seq.map((r) => NAMES[r]).join(" ")}) — intervalo em dias até o próximo vencimento\n`);
  console.log(`| Versão | ${seq.map((_, i) => `#${i + 1}`).join(" | ")} | Soma |`);
  console.log(`|---|${seq.map(() => "--:").join("|")}|--:|`);
  for (const n of names) {
    const r = run(eng[n], seq);
    console.log(`| ${n} | ${r.map(fmt).join(" | ")} | ${fmt(r.reduce((a, b) => a + b, 0))} |`);
  }
}

// Retenção no dia do vencimento e 2 dias depois, depois de Good,Good,Good.
console.log(`\n### Retenção estimada depois de G G G (no vencimento e 2 dias depois)\n`);
console.log(`| Versão | no vencimento | +2 dias |`);
console.log(`|---|--:|--:|`);
for (const n of names) {
  const e = eng[n];
  let now = START;
  let c = e.newCard(now);
  for (let i = 0; i < 3; i++) {
    c = e.review(c, 3, now);
    now = e.due(c);
  }
  const at = (t) => e.retr(c, t)?.toFixed(3);
  console.log(`| ${n} | ${at(now)} | ${at(new Date(now.getTime() + 2 * DAY))} |`);
}

// Carga de revisões em 90 dias: quantas revisões uma carta Good-sempre gera.
console.log(`\n### Revisões em 90 dias, respondendo sempre Good no vencimento\n`);
console.log(`| Versão | revisões | último intervalo (dias) |`);
console.log(`|---|--:|--:|`);
for (const n of names) {
  const e = eng[n];
  let now = START, c = e.newCard(now), count = 0, last = 0;
  while ((now.getTime() - START.getTime()) / DAY < 90 && count < 500) {
    c = e.review(c, 3, now);
    last = (e.due(c).getTime() - now.getTime()) / DAY;
    now = e.due(c);
    count++;
  }
  console.log(`| ${n} | ${count} | ${fmt(last)} |`);
}

// Migração: estado gravado hoje em revisao.json (5.4.2) lido pela 6.0.1.
console.log(`\n### Migração do estado gravado (5.4.2 -> 6.0.1)\n`);
{
  const old = eng["5.4.2 fsrs() (atual)"];
  let now = START, c = old.newCard(now);
  const log = [];
  for (const r of [3, 3, 2, 3]) { c = old.review(c, r, now); log.push({ at: now.toISOString(), rating: r }); now = old.due(c); }
  // Formato gravado hoje (fromFsrs de review.rules.ts)
  const saved = { due: c.due.toISOString(), stability: c.stability, difficulty: c.difficulty, elapsedDays: c.elapsed_days, scheduledDays: c.scheduled_days, learningSteps: c.learning_steps, reps: c.reps, lapses: c.lapses, state: c.state, lastReview: c.last_review?.toISOString() ?? null };
  const status = { 0: "new", 1: "learning", 2: "review", 3: "learning" }[saved.state];
  const d6 = await v6.DefaultScheduler({ version: "FSRS-6", enableShortTerm: false, enableFuzz: false });
  const card6 = { cardId: "ficticio-1", stability: saved.stability, difficulty: saved.difficulty, state: saved.state, scheduleStatus: status, dueAt: new Date(saved.due), lastReviewAt: saved.lastReview ? new Date(saved.lastReview) : null, reps: saved.reps, lapses: saved.lapses, scheduledDays: saved.scheduledDays, learningStep: saved.learningSteps };
  const a = old.review(c, 3, now);
  const b = d6.review({ card: card6, grade: 3, now }).card;
  console.log(`Estado gravado: ${JSON.stringify(saved)}`);
  console.log(`Próxima revisão (Good) em 5.4.2: stability=${a.stability} due=${a.due.toISOString()}`);
  console.log(`Próxima revisão (Good) em 6.0.1 FSRS-6 lendo o estado antigo: stability=${b.stability} due=${b.dueAt.toISOString()}`);
  console.log(`Idêntico: ${a.stability === b.stability && a.due.getTime() === b.dueAt.getTime()}`);
  // FSRS-7: não dá para ler o estado FSRS-6 (falta stabilityFast); reproduz a partir do histórico.
  const d7 = await v6.DefaultScheduler({ version: "FSRS-7", enableShortTerm: false, enableFuzz: false });
  let c7 = d7.newCard({ now: START });
  for (const l of log) c7 = d7.review({ card: c7, grade: l.rating, now: new Date(l.at) }).card;
  console.log(`FSRS-7 reconstruído do histórico (rating+data): ${JSON.stringify({ stability: c7.stability, stabilityFast: c7.stabilityFast, difficulty: c7.difficulty, due: c7.dueAt })}`);
  let threw = null; try { d7.review({ card: card6, grade: 3, now }); } catch (e) { threw = e.message; }
  console.log(`FSRS-7 lendo estado FSRS-6 direto: ${threw ?? "aceitou"}`);
}
```
