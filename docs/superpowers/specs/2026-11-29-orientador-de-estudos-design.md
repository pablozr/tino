# Orientador de estudos — documento de design

Data: 2026-11-29 · Nome: **Tino** (nome de trabalho anterior: "Study")

Convenção deste documento: o que está marcado **[Pablo]** foi dito ou escolhido por ele. O que está marcado **[proposta]** é decisão do autor do documento, aberta a correção.

## 1. Intenção e porquê

Um app pessoal, para um único usuário (Pablo), que cria e mantém atualizada uma rotina de estudos de programação, com um agente orientador dentro dele.

Por quê:

- **[Pablo]** Ele abandona a rotina "por muita preguiça de abrir as coisas". O atrito de começar é o problema central.
- **[Pablo]** A profissão dele está indo para o alto nível: decisões, arquitetura, orientar agentes. Digitar código como exercício é "antiprodutivo".
- **[Pablo]** O agente deve usar a assinatura Claude dele, ser proativo, não enviesado e realista sobre os avanços.
- **[Pablo]** O app deve ser sofisticado e minimalista, "pique Linear dark".

## 2. Objetivos, não-objetivos e antiobjetivos

### Objetivos

1. Começar a estudar custa zero decisão e no máximo um clique: o app já está aberto e a sessão do dia já está pronta.
2. O agente descreve tarefas, encontra materiais, explica, e cria as coisas dentro do app (plano, aulas, revisões).
3. Aulas e cursos em `.md`, com a pedagogia dos cursos da Anthropic (capítulos em ordem, dificuldade progressiva, exercício ao fim de cada lição), gerados a partir do que Pablo pesquisa.
4. Exercícios de alto nível, sem digitar código: decidir, prever, revisar, explicar de volta, especificar.
5. O agente lê os projetos reais de Pablo e usa isso para sugerir estudo e questionar decisões.
6. Avaliação de progresso baseada em evidência, resistente a bajulação.
7. Interface escura, densa, guiada por teclado, no nível de acabamento do Linear.

### Não-objetivos

- Multiusuário, contas, sincronização em nuvem, versão mobile.
- Distribuição pública. (A autenticação por assinatura é de uso individual; distribuir exigiria trocar para API key e é outro projeto.)
- Editor de código ou terminal embutidos, e exercícios de digitar código.
- Substituir Anki, Notion ou um gerenciador de tarefas genérico.
- macOS e Linux. Alvo único: Windows 11.

### Antiobjetivos (falha mesmo que funcione)

- Pablo precisar abrir várias coisas ou decidir o que estudar para começar.
- O agente elogiar sem evidência, ou mudar uma avaliação porque Pablo insistiu.
- Virar um chat genérico com uma lista de tarefas ao lado.
- Depender de lembretes por horário para ser usado.
- Ficar pesado na bandeja a ponto de Pablo fechar o app.

## 3. Restrições

- **Assinatura:** o agente roda localmente via Claude Agent SDK, autenticado pelo login do Claude Code de Pablo. Segundo a documentação da Anthropic (consultada em 2026-11-29), Agent SDK e `claude -p` consomem os limites do plano quando logados com ele, e esse uso é individual. Uma `ANTHROPIC_API_KEY` no ambiente tem precedência e cobraria da API: o app deve iniciar o agente sem essa variável e avisar se ela existir.
- **Limites do plano são compartilhados** com o uso normal de Claude Code de Pablo. Execuções automáticas precisam ser poucas e baratas.
- **Windows 11**, PowerShell, WebView2 presente.
- **[Pablo]** Não gosta de Electron (peso).
- Repositório git público em github.com/pablozr/tino; nada da pasta de dados é versionado.

## 4. Abordagens consideradas

| Abordagem | O que é | Troca | Resultado |
|---|---|---|---|
| Web hospedada | App na nuvem | Sem instalação, mas o agente não consegue usar a assinatura local | Descartada |
| Web local | Servidor Node + navegador | Quase sem empacotamento; sem início automático, bandeja nem atalho global | Descartada depois que o atrito de abrir virou o problema central |
| Electron | Casca nativa com Node embutido | Caminho mais simples para o agente Node; carrega um Chromium inteiro, pesado para app sempre ligado | Descartada: Pablo não gosta e o app fica sempre aberto |
| **Tauri 2 + processo Node à parte** | Casca leve usando WebView2; agente num processo Node separado | Leve; exige um pouco de Rust na casca e cuidado com o ciclo de vida e empacotamento do processo Node | **Escolhida [Pablo aprovou a proposta]** |

Risco aceito da escolha: empacotar um processo Node de vida longa que usa o Agent SDK pode não funcionar pelo caminho do guia oficial do Tauri (que compila o Node num binário e mostra um comando de execução única). Por isso a Fase 0 é um protótipo descartável só para provar esse ponto. **[proposta]** Como o app é pessoal, o plano B aceitável é a casca iniciar o Node já instalado na máquina, sem binário autocontido.

**Atualização de 2026-11-30.** O protótipo provou o agente pela assinatura com streaming, mas a casca Tauri não compila nesta máquina: o Smart App Control do Windows bloqueia executáveis sem assinatura (scripts de build do cargo, erro `os error 4551`, e o `.exe` final). Desligar essa proteção é decisão de Pablo e não foi feito. **[Pablo]** decidiu testar Electron no lugar. O teste passou (roda com o Smart App Control ligado; cerca de 390 MB parado na bandeja) e **[Pablo]** fechou em Electron. As decisões de arquitetura estão em `docs/adr/`, que prevalece sobre esta seção onde houver diferença. O diagrama abaixo continua valendo trocando "Casca Tauri (Rust)" por "casca".

## 5. Arquitetura

```
┌────── Casca Electron (apps/desktop) ───────┐
│ bandeja · início com o Windows · atalho    │
│ global · notificações · janela             │
│                                            │
│  ┌── Interface (apps/web, na janela ───┐   │
│  │ da casca ou no navegador)           │   │
│  │ Hoje · Aula · Orientador · Quadro   │   │
│  └───────────────┬─────────────────────┘   │
└──────────────────┼─────────────────────────┘
                   │ HTTP local · NDJSON · SSE
        ┌──────────┴───────────────────────┐
        │ Servidor (packages/server,       │
        │ processo separado)               │
        │ Agent SDK (assinatura)           │
        │ ferramentas do app               │
        └──────────┬───────────────────────┘
                   │ lê e escreve
        ┌──────────┴───────────┐      ┌──────────────────┐
        │ Pasta de dados       │      │ Repositórios de  │
        │ (.md e .json)        │      │ Pablo (só leitura)│
        └──────────────────────┘      └──────────────────┘
```

Decisões **[proposta]**:

- **Arquivos são a fonte da verdade.** Tudo que o app mostra vem de uma pasta de dados com `.md` e `.json`. A interface observa a pasta e re-renderiza; o agente edita os mesmos arquivos. Sem banco de dados na primeira versão.
- **O agente age por ferramentas próprias do app** (criar tarefa, criar aula, agendar revisão, registrar decisão), além de leitura de arquivos e busca na web. Assim as escritas ficam validadas e no formato certo.
- **Acesso aos repositórios é só leitura**, restrito a uma lista de pastas que Pablo autoriza na configuração.
- **Interface:** React + TypeScript + Vite, CSS Modules com tokens em variáveis CSS (estilo em arquivo próprio, ver ADR 0007).
- **Revisão espaçada:** algoritmo FSRS por biblioteca pronta.

### Arquitetura do repositório **[Pablo aprovou em 2026-11-30]**

Vale a partir da Fase 1. O protótipo em `spike/` fica fora dela.

```
tino/
  apps/
    desktop/   casca (janela, bandeja, início automático, atalho, notificações)
    web/       interface React
  packages/
    core/      domínio puro e contratos
    vault/     pasta de dados
    agent/     orientador e corretor
    server/    servidor local
  docs/
  spike/       descartável, fora do workspace
```

| Camada | Responsabilidade | Depende de |
|---|---|---|
| `core` | Tipos, esquemas, regras (formato de aula, agendamento de revisões, sessão de reserva), contrato de mensagens entre interface e servidor, e as portas. Sem disco, rede nem agente. | nada |
| `vault` | Ler, escrever e observar os `.md` e `.json`, validando pelos esquemas do `core`. | `core` |
| `agent` | Agent SDK: orientador, corretor, ferramentas do app, prompts, limpeza das variáveis de ambiente. Recebe a porta do `vault` pronta. | `core` |
| `server` | HTTP local com streaming, casos de uso, execuções agendadas. Único lugar que conhece as implementações concretas e liga uma na outra. | `core`, `vault`, `agent` |
| `web` | Telas e design system. Fala só com o servidor. | `core` (só tipos) |
| `desktop` | Inicia e encerra o servidor. Nenhuma regra de negócio. | nada do domínio |

Regras:

- **Dependência só para baixo**, conferida por máquina: cada pacote declara no próprio `package.json` só o que pode importar, e uma checagem do grafo de imports (dependency-cruiser ou eslint-plugin-boundaries, à escolha de quem construir) roda junto com os testes. **[proposta]**
- **Servidor é processo à parte da casca.** Servidor mais interface rodam no navegador sem casca nenhuma, para desenvolver e como reserva.
- **Só o `vault` toca a pasta de dados.** Os arquivos são a fonte da verdade; qualquer índice é cache descartável, reconstruível apagando; escrita atômica (arquivo temporário e renomear); o disco é gravado antes de a interface atualizar; o observador de arquivos agrupa eventos em rajada. **[proposta]**
- **O corretor tem entrada própria dentro de `agent`**, que não recebe o histórico do chat.
- **O que não precisa do agente fica no `core`**: conferir cartão de seleção, calcular próxima revisão, montar sessão de reserva.
- **Arquivos puros [Pablo]:** um arquivo, um papel (contrato, implementação ou montagem, nunca dois). Contratos moram só no `core`. Implementação não declara tipo exportado. `index.ts` só reexporta. Na interface, componente só desenha, busca de dados fica em hooks e estilo em arquivo próprio.
- **Agrupar por assunto, não por tipo de arquivo [Pablo aprovou]:** dentro de `core` e de `web`, as pastas são os assuntos do domínio (`lesson/`, `review/`, `session/`, `grading/`), e o papel do arquivo aparece no sufixo (`lesson.types.ts`, `lesson.rules.ts`). As portas ficam juntas em `core/ports/`.
- **Porta só onde há segunda implementação real ou falsa de teste:** `VaultPort`, `TutorPort`, `GraderPort`. Nada de porta para tudo. **[proposta]**
- **Casca fina:** processo principal só com janela, bandeja e ciclo de vida; preload expondo o mínimo; interface tratada como não confiável. **[proposta]**
- **Testes** automatizados em `core` e `vault`. npm workspaces, TypeScript em tudo, design system dentro de `web`.

### Pasta de dados (formato inicial)

```
dados/
  perfil.md              modelo do aluno: o que sabe, onde trava, objetivos
  plano.md               plano corrente (semanas, focos)
  hoje.json              sessão do dia, gerada pelo agente
  entrada/               links e temas colados, ainda não processados
  cursos/<curso>/COURSE.md
  cursos/<curso>/01-tema.md ...
  revisoes/cartoes.json  cartões e estado FSRS
  decisoes/AAAA-MM-DD-titulo.md
  avaliacoes/            resultado de cada exercício, com régua e evidência
  relatorios/AAAA-Www.md relatório semanal
  conversas/             histórico do chat
```

### Formato de aula

Cada aula `.md` tem cabeçalho (objetivo, pré-requisitos, duração estimada) e quatro blocos em ordem: **explicação**, **exemplo**, **exercício**, **checagem**. O exercício declara seu tipo (decidir, prever, revisar, explicar de volta, especificar) e traz a régua de correção, que fica oculta na interface até a resposta ser enviada.

## 6. Funcionalidades

### 6.1 Presença sem atrito
- Inicia com o Windows, minimizado na bandeja.
- **[proposta]** Ao iniciar (não por horário), o agente monta a sessão do dia se ainda não houver uma. Uma única execução por dia.
- Notificação nativa quando a sessão está pronta; o clique abre direto no primeiro item.
- Atalho global traz a janela com o chat focado.
- O primeiro item da sessão é sempre pequeno (uma pergunta de revisão), já aberto na tela.

### 6.2 Tela "Hoje"
```
┌───────────────────────────────┬──────────────────┐
│ HOJE · 25 min                 │ Orientador       │
│ 1. Revisão (3 perguntas)  ▶   │                  │
│ 2. Aula: <tema>               │ ...              │
│ 3. Decisão no projeto <x>     │                  │
├───────────────────────────────┤                  │
│ [conteúdo do item ativo]      │ > pergunta...    │
└───────────────────────────────┴──────────────────┘
```
Lista curta à esquerda, conteúdo do item ativo abaixo, chat fixo à direita.

Os mockups aprovados (`docs/design/mockups/`) prevalecem sobre o esboço: o orientador é uma tela própria e é aberto de qualquer item ('Perguntar sobre esta aula'); a coluna direita de Hoje é Andamento.

### 6.2.1 Quadro
- Kanban mantido pelo orientador, sem trabalho manual, conforme `docs/design/mockups/quadro.html`.
- Colunas Guardado, A fazer, Esta semana e Feito, com faixas por assunto (curso ou projeto) e a opção "Sem faixas".
- Na Fase 1, derivado só das aulas dos cursos (escritas e planejadas), do progresso e da sessão do dia; Guardado fica vazio.
- Na Fase 2 entram itens guardados da caixa de entrada, cartões de revisão e "acertou x de y".
- Na Fase 3, decisões de projeto e faixas de projetos.

### 6.3 Chat com o orientador
- Sempre visível, com contexto do item aberto.
- **[Pablo]** O fluxo básico: ele descreve o que quer estudar ou fazer; o agente transforma em tarefas, materiais, explicações e itens no app.
- Mostra as ações do agente (criou aula, agendou revisão) como eventos clicáveis.

### 6.4 Cursos e aulas
- Caixa de entrada: Pablo cola link ou tema; o agente pesquisa e gera um curso no formato da seção 5.
- **[proposta]** Player: a aula é o `.md` renderizado, bloco a bloco, sem chamar o agente. O agente só é acionado quando Pablo pergunta algo no chat ou envia um exercício. Assim a aula abre na hora e funciona mesmo com o limite do plano esgotado.
- **[proposta]** Desde a Fase 1 o agente gera aulas e cursos a pedido pelo chat ("quero estudar X"). A caixa de entrada da Fase 2 é o mesmo recurso com um atalho de colar e uma fila.
- Cada aula concluída gera cartões de revisão (a partir da Fase 2).

### 6.4.1 Primeiro uso **[proposta]**
Na primeira execução o orientador faz uma entrevista curta pelo próprio chat (objetivo profissional, o que já domina, quanto tempo por dia, quais pastas de projeto pode ler) e escreve `perfil.md` e `plano.md`. Não há tela separada de cadastro. A leitura de repositórios para refinar o perfil só entra na Fase 3.

### 6.5 Exercícios sem digitar código
Cinco tipos: decidir, prever, revisar (ler um diff e apontar problemas), explicar de volta, especificar (escrever o pedido que daria a um agente). Respostas em texto ou por seleção. Sempre que possível o material vem dos projetos reais de Pablo.

### 6.6 Projetos
- O agente lê os repositórios autorizados e seus commits.
- Sugere temas de estudo a partir do que está sendo construído.
- Questiona decisões de arquitetura que encontrou.
- Diário de decisões: registra a decisão, o motivo e uma data de retorno; na data, verifica no repositório se a decisão se sustentou.

### 6.7 Avaliação honesta **[proposta de desenho, não validada por pesquisa]**
- Corretor separado: a correção é feita por outra execução do agente, que recebe só a régua e a resposta, sem o chat.
- A régua é fixada antes da resposta.
- Toda avaliação cita a evidência (trecho da resposta, commit, resultado de revisão).
- Uma avaliação só muda com argumento novo; insistência não conta, e a tentativa fica registrada.
- Contestação: é uma ação própria no item avaliado, não uma conversa com o orientador. O argumento vai para uma nova execução do corretor, que recebe régua, resposta, nota anterior e o argumento, sem o chat. O orientador nunca altera nota.
- Revisão espaçada: Pablo nunca se dá nota. Cartões de seleção ou resposta curta são conferidos pelo próprio app, sem agente. Cartões de texto livre são corrigidos em lote, numa única execução do corretor ao fim da revisão. A nota do FSRS deriva do acerto e do tempo de resposta.
- Antes de o corretor existir (Fase 1), o exercício apenas revela a régua depois da resposta e não registra nota nem progresso.
- Relatório semanal seco: o que avançou, o que estagnou, o que foi evitado.
- O progresso exibido deriva só das avaliações e do diário de decisões, nunca de autoavaliação.

### 6.8 Rotina viva
- O plano é replanejado quando Pablo falta ou adianta; o agente explica a mudança em uma linha.
- O perfil do aluno é atualizado a cada avaliação.

### 6.9 Quando o agente não pode rodar, e orçamento **[proposta]**
- A sessão de amanhã é gerada ao fim da sessão de hoje; a geração ao iniciar o PC é só o reforço para quando isso não aconteceu.
- Sem agente (limite esgotado, login expirado, sem rede), o app monta sozinho uma sessão de reserva: revisões vencidas mais a próxima aula já escrita do curso corrente. Um aviso discreto diz o motivo; nunca uma tela de erro no lugar da sessão.
- Teto de execuções automáticas: uma geração de sessão por dia (que também verifica decisões com retorno vencido) e um relatório por semana. Geração de curso, leitura de repositórios e correção só acontecem em resposta a uma ação de Pablo.

### 6.10 Design
- Escuro por padrão, superfícies quase pretas, paleta praticamente acromática com um único acento.
- Inter; hierarquia por peso e tamanho, não por cor.
- Densidade alta, tudo acessível por teclado, paleta de comandos em Ctrl+K com atalhos visíveis nas dicas.
- Cores geradas em LCH a partir de poucos parâmetros (base, acento, contraste).
- Mockups aprovados por Pablo antes de qualquer tela ser implementada.

## 7. Roadmap

| Fase | Entrega | Pronto quando |
|---|---|---|
| 0. Fundação | Protótipo descartável: casca Tauri (Tauri substituído por Electron, ADR 0001) + processo Node + Agent SDK na assinatura. Mockups e tokens de design. | Uma mensagem enviada pela janela recebe resposta em streaming usando o plano, com o app iniciado pela bandeja; mockups aprovados |
| 1. Hoje | Casca Electron definitiva, sem empacotar (bandeja, início automático, atalho, notificação), pasta de dados, chat, entrevista inicial, aulas geradas a pedido, sessão do dia gerada e sessão de reserva, player de aula, Quadro derivado (cursos e sessão do dia). Exercícios só revelam a régua, sem nota. O primeiro item da sessão é uma pergunta curta sobre a aula anterior. | Pablo liga o PC e chega a uma aula pronta com um clique |
| 2. Memória | Corretor separado com registro de evidência, revisão espaçada (o primeiro item passa a ser revisão), perfil do aluno atualizado pelas avaliações, caixa de entrada que vira curso, Quadro com guardados e revisões | Um link colado vira curso; aulas concluídas voltam como revisão nos dias certos; cada nota aponta sua evidência |
| 3. Projetos | Leitura de repositórios, sugestões, diário de decisões, exercícios sobre o código de Pablo, decisões no Quadro | A sessão do dia inclui um item tirado de um projeto real |
| 4. Honestidade | Contestação de nota, relatório semanal, replanejamento automático | O relatório semanal sai sozinho e uma contestação sem argumento novo é recusada e registrada |
| 5. Polimento | Paleta de comandos, desempenho, refinamento visual | Uso diário sem atrito conhecido; memória ociosa aceitável para Pablo |

Cada fase vira seu próprio plano de implementação. A Fase 0 é descartável por definição: o que ela ensina volta para este documento antes da Fase 1.

## 8. Deixado para quem construir

- Protocolo exato entre interface e processo Node (HTTP, WebSocket ou eventos do Tauri).
- Esquemas JSON detalhados de `hoje.json`, cartões e avaliações.
- Como a casca supervisiona o processo Node (reinício, encerramento junto com o app).
- Biblioteca de renderização de Markdown e de observação de arquivos.
- Estrutura de componentes e de estado da interface.
- Texto dos prompts do orientador e do corretor.

## 9. Em aberto (com padrão proposto)

| Questão | Padrão **[proposta]** |
|---|---|
| Onde fica a pasta de dados | `Documentos\Tino`, configurável |
| Quais repositórios o agente pode ler | Lista escolhida por Pablo na primeira execução |
| Duração da sessão diária | 25 minutos, ajustável |
| Idioma do conteúdo | pt-BR, termos técnicos em inglês |
| Atalho global | Ctrl+Alt+S |
| Modelo usado em cada papel | Orientador no modelo padrão do plano; geração da sessão diária e corretor num modelo mais barato |
