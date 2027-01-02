# Aulas, revisão e privacidade no Tino

## Ler e escrever fórmulas nas aulas

No Markdown da aula, coloque a fórmula em LaTeX entre dois pares de cifrões. Use `$$x^2 + y^2 = z^2$$` no meio de uma frase ou coloque cada par de cifrões em uma linha própria para destacar a fórmula.

```markdown
$$
\frac{a}{b}
$$
```

O Tino desenha a fórmula em MathML, que expõe sua estrutura ao leitor de tela. O Narrador do Windows reconheceu frações, somas e potências no teste do app empacotado. A fala seguiu o idioma de matemática do Narrador. [Conferência com o Narrador e o app empacotado](superpowers/specs/2026-12-11-formulas-narrador-e-app.md)

Valores como `R$ 5` continuam como texto. Se o Tino não conseguir interpretar uma fórmula, ele mostra o LaTeX original como código. Na conversa, a expressão aparece como texto.

## Editar uma aula em passos

As aulas novas ensinam em 1 a 3 passos. Cada passo explica uma parte e confere a ideia em dois casos. Você pode editar o arquivo `.md` da aula à mão:

- As perguntas de cada passo ficam no topo do arquivo, em `steps`.
- O texto do passo fica no corpo, em uma seção `## Passo: <id>`, com o mesmo `id` e na mesma ordem de `steps`. As seções ficam nesta ordem: `## Explicação` (a abertura), os passos e `## Exemplo` (o fechamento).
- Toda pergunta de passo tem 3 opções e só uma certa. No `check` e no `secondCase`, cada opção errada precisa de `repair`, que conserta aquele erro, e `why` explica a certa. O palpite (`prediction`) é opcional e nunca vale nota.
- Não use títulos de nível 2 (`##`) dentro do texto. Use `###`.

```markdown
---
title: O 200 OK que a réplica não viu
summary: por que o dado gravado some na leitura seguinte
objective: Decidir de onde ler um dado que o usuário acabou de gravar.
minutes: 15
concepts:
  - atraso-de-replica
steps:
  - id: promessa
    title: O que o 200 promete
    prediction:
      question: O líder respondeu 200. A réplica já tem o dado?
      options:
        - text: Sim, sempre
          correct: false
        - text: Não dá para saber
          correct: true
        - text: Não, nunca
          correct: false
    check:
      question: O atraso é de 900 ms e a leitura espera 200 ms. O que aparece?
      options:
        - text: O nome antigo
          correct: true
        - text: O nome novo
          correct: false
          repair: Aos 200 ms a réplica ainda não aplicou a mudança.
        - text: Um erro
          correct: false
          repair: A réplica responde normalmente, com o que ela tem.
      why: A espera termina antes de a réplica aplicar a mudança.
    secondCase:
      question: O líder agora espera a réplica antes do 200. O que aparece?
      options:
        - text: O nome antigo
          correct: false
          repair: O 200 só sai depois que a réplica aplicou.
        - text: Um erro
          correct: false
          repair: Nada falhou, a resposta só demorou mais.
        - text: O nome novo
          correct: true
      why: O 200 passou a prometer também a réplica.
exercise:
  kind: explicar
  prompt: Uma IA propôs esperar 200 ms antes de ler. Você aprova? Por quê?
  rubric:
    criteria:
      - Diz que o atraso pode passar de 200 ms
---
## Explicação

Ana troca o nome, recarrega a página e vê o nome antigo.

## Passo: promessa

Não dá para saber. O líder responde depois de gravar nele mesmo, sem esperar a réplica.

## Exemplo

O caso completo, o limite e a alternativa.
```

`sources` (páginas lidas para escrever a aula) e `variant` em cada cartão (outro caso da mesma ideia) também são opcionais. Na revisão, a primeira vez usa a pergunta original; depois, as duas formas se alternam. Aulas sem `steps` continuam valendo.

## Ver o que fazer agora

O Tino abre em **Agora**. A tela mostra uma coisa para fazer, o motivo, o tempo estimado quando há um, e um botão. Enter também aciona o botão. **Depois disso** mostra o passo seguinte.

Se a correção de uma resposta de texto falhar, por exemplo sem internet, **Agora** e o resumo da revisão mostram quantas respostas estão sem nota. Escolha **Corrigir agora** para tentar de novo. O cartão só volta à revisão depois de ter nota. Se você apagar uma aula ou um cartão no cofre, eles saem da revisão do dia. O mesmo vale para os cartões de um estudo arquivado, que voltam se você o desarquivar.

- **Revisar:** cartões que vencem hoje ou estão atrasados vêm antes da aula nova. Se você errou alguma dessas perguntas marcando **Tenho certeza**, o motivo diz quantas, sem dizer quais. Se em uma aula você errou os dois casos de uma parte, um cartão dessa aula entra no dia seguinte mesmo sem vencer, e o motivo cita a parte. Valem no máximo três aulas por dia, um cartão de cada.
- **Reler uma aula:** aparece quando a próxima aula depende de outra em que sua última resposta foi errada. O motivo cita o erro. Abrir a aula já resolve o pedido, e **Seguir para a aula…** pula a releitura. O pedido só volta se você errar de novo. Em **Estudo**, o selo **Próximo passo** fica na mesma aula. Essa marca fica só neste navegador: em outro, o pedido pode reaparecer até você responder ao primeiro passo da aula nova. Se a aula tem cartões na revisão do dia, vale a revisão, e depois dela o Tino só pede a releitura no mesmo dia se você errar o exercício da aula mais tarde.
- **Continuar a aula:** se você parou no meio de uma aula em partes, a tela diz em qual, como **Continuar a aula 02, parte 2 de 2**. A aula abre no topo, e **Ir para a parte 2** leva ao ponto em que você parou.
- **Preparar a aula:** a aula está no plano, mas ainda não foi escrita. Clique em **Preparar a aula** e espere alguns minutos. Você pode ir para outra tela: a escrita continua, mesmo se você recarregar a página. **Cancelar** para a escrita, e fechar o Tino também. Quando a aula fica pronta, aparece **Começar a aula**. Se falhar, a tela mostra o motivo e **Tentar de novo**.
- **Fechar o teste:** aparece quando o prazo do teste da sua direção termina, também em dia livre. A tela mostra em quantos dias você estudou, quantas aulas concluiu e a pergunta que o teste queria responder. **Continuar** mantém a direção, **Ajustar** reabre as perguntas com suas respostas e **Trocar de direção** mostra as outras da mesma pesquisa. O que você estudou fica guardado. Se havia uma revisão começada, ela vem antes.
- **Escolher o que estudar:** aparece quando nenhum estudo está em foco ou quando o estudo em foco terminou. Se ele terminou e outro já está começado, a tela oferece antes a próxima aula desse outro. Escolha um estudo da lista, escreva em **Quero aprender…** para levar o pedido à conversa ou clique em **Não sei o que estudar** para [descobrir seu rumo](#descobrir-seu-rumo).

Ao fim de uma revisão, o que você errou volta uma vez, sem valer nota, mesmo que você tenha recarregado a tela no meio. Antes do placar, o resumo cita no máximo duas perguntas: **Você errava isto e hoje acertou**, para um cartão errado em um dia anterior e acertado hoje (sem ser chute), e **O que ainda falha**, para um errado hoje e também antes. Resposta ainda sem nota não conta, e sem um caso desses o resumo não diz nada.

**Só tenho 10 minutos**, ao lado do botão, troca o passo por um que cabe nesse tempo: alguns cartões, mesmo os que só venceriam outro dia, ou, sem cartões, uma parte da aula, e diz qual. A revisão abre só com os cartões mostrados e termina neles; os outros continuam para depois. **Ver o passo completo** desfaz a troca. A opção não aparece quando o passo já leva 10 minutos ou menos.

Com uma rotina semanal, a tela muda em dois momentos:

- **Dia livre:** a tela diz que hoje não é dia de estudo e oferece uma revisão curta, se você quiser. Sem cartões, oferece o próximo passo do estudo.
- **Semana passada:** na primeira vez que você abre o Tino em uma semana nova (de segunda a domingo), um bloco conta em quantos dias você estudou e quantas aulas concluiu. Quando há o caso, ele cita também uma pergunta que você errava e passou a acertar naquela semana e uma que ainda falha, com **Rever a aula**. Se um dia combinado não teve estudo nas duas últimas semanas, ele propõe tirar esse dia. **Manter** deixa a rotina como está, **Tirar** remove o dia e **Editar** abre a lista de dias. O bloco fica ali até você responder e depois só volta na semana seguinte. Semanas mais antigas não se acumulam.

Sem rotina, nada disso aparece.

O **foco** é o estudo de onde vem a próxima aula. Para trocar, abra outro estudo e clique em **Definir como foco**.

No alto, no máximo uma linha lembra o que ficou aberto, nesta ordem: a pesquisa do seu rumo em andamento ou parada antes do fim, as direções prontas para escolher, a decisão de ajustar ou trocar que você ainda não concluiu, um pedido que ficou sem conclusão na **Conversa** nos últimos 7 dias e, sem rotina e depois da primeira aula concluída, **Combinar os dias de estudo**. **Dispensar** tira o pedido da Conversa dessa linha.

Os links guardados, o andamento do plano e os últimos 14 dias ficam em **Rumo**, na barra lateral.

## Descobrir seu rumo

Use **Rumo** quando não souber o que estudar. O Tino pesquisa na web o que pesa na sua área hoje e recomenda uma direção para testar por 7 a 14 dias.

1. Clique em **Descobrir meu rumo** e responda a quatro perguntas, uma por vez. Na primeira vez, sem estudo, rotina nem itens guardados, Rumo mostra só a **Direção**, já na primeira pergunta.
2. Confira o texto em **Vou pesquisar com isto**. Só ele e a data de hoje entram na pesquisa; seu perfil, não. O Tino barra e-mail, mas não reconhece nomes: tire nomes de pessoas e de empresas.
3. Se um post deixou você em dúvida, cole o texto dele. O Tino não abre posts que exigem login e trata o texto colado como pista, não como prova.
4. Clique em **Pesquisar**. A pesquisa usa a cota da sua conta do Claude e pode levar alguns minutos. Você pode mudar de tela ou recarregar a página: a pesquisa continua. **Cancelar** para, e fechar o Tino também: ao voltar, o texto está preenchido e **Pesquisar de novo** repete, só quando você clica.

O resultado traz duas ou três direções, e só uma é para **Agora**. Cada uma mostra o que há a favor e contra, o que você já tem, o que falta, o teste e as fontes abertas na pesquisa. **Não se preocupe com** lista o que dá para ignorar. Uma direção marcada **Só observe** ainda não tem sinal suficiente e não pode ser escolhida.

**Começar por aqui** cria o estudo com o plano, põe esse estudo em foco e prepara a aula 1. Tudo isso continua se você recarregar a página. Nessa etapa o Claude recebe também o seu perfil, como em todo curso novo. Em seguida, logo abaixo da direção escolhida, o Tino sugere os dias de estudo: mude o que quiser e clique em **Confirmar e ir para Agora**. Se algo falhar no meio, **Continuar de onde parou** retoma sem criar outro estudo.

A mesma tela tem outras partes:

- **Foco atual:** o estudo de onde vem a próxima aula. **Trocar**, que só aparece quando há outro estudo, escolhe outro.
- **Minha semana:** os dias, os minutos e os lembretes da sua rotina.
- **Para decidir:** os links e as ideias que você guardou.
- **Ver o que mudou:** pesquisa de novo a partir do rumo que você escolheu e pode concluir que nada muda seu plano. Só roda quando você clica.

Cada pesquisa fica em um arquivo da pasta `rumos/`, na pasta dos estudos. Se ela falhar ou for cancelada, nada é gravado e o rumo anterior continua valendo. Um arquivo com erro fica como está, e a tela avisa qual é.

## Buscar e pedir aulas

Use **Ctrl K** ou **Buscar** na barra lateral para achar um estudo, uma aula ou uma tela pelo nome.

No **Estudo**, o caminho das aulas fica no centro e a conversa do curso ao lado. O botão **Conversa** recolhe e reabre a conversa; em janela estreita, **Aulas** e **Conversa** alternam o que aparece. Quando a aula aberta no caminho ainda não foi escrita, **Pedir aula** põe a mensagem pronta nessa conversa; envie para o orientador escrever a aula.

Se o estudo não tem mapa de conceitos, **Montar o mapa** pede um ao orientador. A montagem continua se você mudar de tela ou recarregar a página. **Cancelar** para, e fechar o Tino também. Se falhar, a tela mostra o motivo e **Tentar de novo**.

Cada aula do caminho diz em palavras o que as suas respostas já provaram:

- **Sem prova**: o exercício e os cartões ainda não têm resposta. As perguntas no meio da aula não entram nesta conta.
- **Prova incompleta**: há respostas, mas a conta não fechou.
- **Provado**: depois do último erro, você acertou em 2 dias diferentes, e um dos acertos veio 7 dias ou mais depois da vez anterior.
- **Hora de rever**: já foi provado, mas um cartão venceu.
- **Errou na última**: a última resposta corrigida foi errada, e a conta recomeçou.

**Aula concluída** é outra coisa: você terminou a aula, tenha provado ou não. Abra a aula para ver a conta em uma frase e, em **respostas**, a data e o resultado de cada uma. Quando um acerto não conta, o motivo aparece ao lado, como chute ou mesmo dia de outro acerto.

Se a próxima aula depende de uma que você errou na última vez ou que está na hora de rever, uma linha acima dela sugere qual rever e leva até lá. É só um aviso: a próxima aula continua aberta.

Um erro que você ainda não corrigiu volta na próxima aula do curso, em outro caso, quando combina com o assunto dela. A aula avisa logo abaixo do objetivo, como em "Retoma um erro da aula 02", e diz qual era depois que você responde o exercício. Ele sai da lista quando você acerta, sem chutar, a mesma pergunta ou outra que trata do mesmo erro.

Embaixo do caminho, **Como estou indo** reúne os erros frequentes, a lembrança depois de 7 dias e a comparação entre certeza e acerto. Os guardados do curso ficam logo depois. Cada parte só aparece quando tem dados.

## Não perder o que você escreveu

O que você digitou e ainda não enviou continua na tela se você recarregar a página: a mensagem em **Conversar**, a resposta do exercício e a da checagem da aula. O texto fica só nesta aba do navegador. Fechar a aba ou o app apaga o rascunho.

Recarregar a página não interrompe a resposta: ela continua aparecendo na conversa. Se o Tino fechar antes de o orientador responder, a pergunta continua na conversa com **Ficou sem resposta.** e **Tentar de novo**. Nada é enviado sozinho.

O que você marca em cada passo fica na pasta de dados. A aula continua de onde você parou em qualquer navegador ou no aplicativo, e o Tino sabe em que passo você errou quando você conversa com ele. Vale a primeira resposta, e nada disso conta como nota.

Se você errou os dois casos de uma parte, o Tino sugere rever essa parte antes do exercício. Clique no nome para voltar a ela. A parte também traz um cartão da mesma aula para a revisão do dia seguinte e vai para quem escreve a próxima aula do estudo, junto dos erros abertos.

A parte sai da lista quando você acerta, sem marcar que chutou, o exercício ou um cartão daquela aula em outro dia. Acertar no mesmo dia não basta, porque a explicação acabou de ser lida. Depois de 60 dias ela deixa de voltar. Ela não muda sua nota nem o mapa.

O arquivo de cada aula fica na pasta do estudo, em `cursos/<estudo>/NN-titulo.md`.

## Catálogo local de motores

O servidor entrega o catálogo ao seletor em `GET /api/engines`. Cada opção de modelo traz os níveis de esforço oferecidos pelo Tino. O valor `default` representa o esforço padrão do motor.

O Codex também informa `loginStatus`, separado da instalação. O Tino consulta `codex login status` com limite de dois segundos para identificar o login por conta ChatGPT. Requisições simultâneas compartilham a consulta e o resultado é reutilizado por cinco segundos. Falha na consulta, modo de autenticação diferente ou CLI ausente retornam `unknown`. O Tino não abre arquivos de credenciais nem repassa a saída do comando. [Referência do comando](https://learn.chatgpt.com/docs/developer-commands?surface=cli#codex-login)

O Claude informa o mesmo campo consultando o JSON de `claude auth status` na CLI instalada no PATH. Só o login por conta Claude confirma `logged_in`. Sem a CLI, com outro modo de autenticação ou com falha, o estado é `unknown`. Vale o mesmo limite e reaproveitamento da consulta. O Tino devolve só o estado, sem ler arquivos de credenciais. [Comando do Claude Code](https://code.claude.com/docs/en/cli-reference#cli-commands)

- **Claude** lista os modelos que a CLI `claude` instalada oferece para a conta conectada, com o do chat em primeiro lugar. Sem ela, pergunta à CLI que vem com o Tino. Atualizar a CLI atualiza a lista. Os apelidos aparecem como o ID da versão. Uma preferência antiga com apelido é resolvida para o ID da versão que aparece no catálogo. Cada modelo oferece, entre `low`, `medium` e `high`, os esforços que a CLI informa. [Modelos do Claude Code](https://code.claude.com/docs/en/model-config#model-aliases) · [Esforço no Claude](https://platform.claude.com/docs/en/build-with-claude/effort)
- **Codex** lista os modelos que o `codex app-server` informa (`model/list`) no perfil do piloto. Precisa do executável nativo no PATH. O estado de instalação vem do executável encontrado pelo servidor. O catálogo aparece mesmo sem instalação ou login. [Modelos no Codex](https://learn.chatgpt.com/docs/models) · [Configuração do esforço](https://learn.chatgpt.com/docs/config-file/config-reference)

A lista vale por dez minutos, e **Conferir login** a lê de novo. Se a consulta falhar, o Tino usa a última lista lida ou, sem ela, uma lista de reserva com os modelos da configuração e o GPT-6.2 Sol e Astra.

As opções descrevem o catálogo local. O acesso a cada modelo depende da conta e do cliente, e esta rota não comprova acesso nem altera o motor em uso.

### Preferência local do seletor

`GET /api/engines/preference` devolve `{ preference: null }` se não houver escolha válida no catálogo atual.
`POST /api/engines/preference` aceita um JSON com `engineId`, `modelId` e `effort` e devolve `{ preference }`.
Uma combinação fora do catálogo devolve 400 e conserva a escolha anterior. O catálogo inclui os modelos do Codex mesmo quando o executável está ausente. O estado da instalação continua vindo de `GET /api/engines`.

A preferência fica em `%LOCALAPPDATA%/Tino/engine-preference.json` por padrão, por usuário da máquina. Para isolar uma instância, use `--engine-preference-dir <pasta>` ou `TINO_ENGINE_PREFERENCE_DIR` com uma pasta fora da pasta dos estudos. O servidor lê e grava `engine-preference.json` nessa pasta.
A escolha fica salva e vale a partir da próxima mensagem. Sem escolha, a conversa usa o modelo configurado do Claude. Com `VITE_TINO_ENGINE_PICKER=0` no servidor, a escolha do Claude não é aplicada. Para usar o Codex, ative também o piloto, que vale só para a conversa e vem desligado. Veja [Provedores e modelos](../README.md#providers-and-models) (em inglês).

### Idioma

Em **Configurações**, na seção **Idioma**, escolha **Português** ou **English**. As telas trocam na hora. Cursos, aulas e conversas que já existem ficam no idioma em que foram escritos.

A primeira abertura grava o idioma: português se já houver estudos ou se o Windows estiver em português, e inglês nos outros casos. `GET /api/language` devolve `{ language }`, e `POST /api/language` troca entre `pt` e `en`. Com `TINO_LANGUAGE_CHOICE=0` no servidor, o `GET` devolve `pt`, o `POST` devolve 404 e nada é gravado.

A escolha fica em `language.json`, na mesma pasta de `engine-preference.json`. Os termos em inglês estão no [glossário em inglês](glossary.md). Em desenvolvimento, `npm run dev` e `npm run desktop` guardam essas escolhas em `.cache/preferencia-dev`, separadas das do Tino instalado.

### Aparência

Em **Configurações**, na seção **Aparência**, escolha o tema: **Noite**, **Dia** ou **Igual ao Windows**.

### Lembrete diário

No app de desktop instalado ou no zip portátil, em **Configurações**, na seção **Lembrete diário**, ligue o lembrete e escolha o horário. Ele vem desligado, com o horário em 19:00. A partir desse horário, se houver cartões para rever e você ainda não tiver estudado no dia, o Tino mostra uma notificação do Windows, no máximo uma vez por dia. Clicar nela abre a tela **Agora**.

Se você tem uma rotina semanal, valem os dias e as horas dela no lugar do horário das Configurações: o aviso sai só em dia de estudo com hora marcada, e também quando há só uma aula para fazer.

O Tino precisa estar aberto, mesmo que só no ícone perto do relógio. Se o computador estiver dormindo ou o app fechado no horário, o aviso aparece quando voltar, no mesmo dia. A consulta só lê os seus estudos e não chama a IA. A escolha fica em `%APPDATA%\Tino\reminder.json`.

## Atualizar e desinstalar

**Instalador.** O Tino instalado confere se há versão nova ao abrir e a cada 4 horas. A atualização baixa em segundo plano e é instalada quando você escolhe **Sair** no ícone do Tino perto do relógio, com **Rumo** ou **Configurações** na tela, depois que o servidor para. Quando ela está pronta, um pop-up oferece **Atualizar agora**: o Tino fecha e abre de novo já atualizado, e o texto que você ainda não enviou se perde. Se houver uma resposta ou gravação em curso, ele pede para esperar e tentar de novo. **Depois** fecha o aviso até a próxima abertura. Fechar a janela no **X** só oculta o app: para sair de verdade, use **Sair**. Ao usar **Sair** com uma atividade de estudo ou gravação aberta, a instalação espera a próxima saída. Em **Configurações > Sobre**, **Procurar atualização** tenta de novo na hora; se falhar, aparece **"Não foi possível procurar uma atualização. Tente de novo."**

**Claude Code e Codex.** Ao abrir e a cada 30 minutos, o Tino compara a versão instalada de cada CLI com a publicada no npm. Se houver uma mais nova, um pop-up oferece **Atualizar agora**, que roda `claude update` ou `codex update` neste computador e relê a lista de modelos. Nada é atualizado sem o clique. `GET /api/engines/updates` lista as versões novas, e o `POST` com `engineId` atualiza.

**Zip portátil.** O zip não se atualiza sozinho: ele só avisa que há versão nova e mostra o link da release para baixar e trocar a pasta à mão. Em **Configurações > Sobre**, **Procurar atualização** também mostra a versão disponível e o link para baixar.

**Desinstalar.** Abra Configurações do Windows, Aplicativos, Tino e escolha Desinstalar. Isso remove o app, não os seus estudos.

**Onde ficam os dados.** Os estudos ficam em `Documentos\Tino`. O índice, os logs técnicos de uso, a preferência de provedor e o idioma ficam em `%LOCALAPPDATA%\Tino`, assim como as cópias de segurança dos estudos. O diagnóstico do app, que também registra falhas da tela, fica em `%APPDATA%\Tino\diagnostics`. Nada disso está na pasta de instalação, então atualizar ou desinstalar não apaga seus estudos. No app instalado, **Configurações > Sobre** tem **Abrir pasta dos estudos** e **Abrir pasta de logs** (este abre a pasta de diagnóstico).

## Cópias de segurança

Ao abrir o app, e quando o dia vira com ele aberto, o Tino copia a pasta dos estudos para `%LOCALAPPDATA%\Tino\backups`, uma vez por dia. Ficam as 7 cópias diárias mais recentes e mais 4 semanais. Se a pasta dos estudos encolher para menos da metade, as cópias maiores não são descartadas. Uma cópia feita com o relógio adiantado continua na lista e não impede a cópia do dia certo.

Em **Configurações > Cópias de segurança**, **Restaurar** pede confirmação, guarda o estado atual numa cópia marcada **Antes de restaurar** (ficam pelo menos todas as dos últimos 7 dias e as 5 mais recentes das anteriores) e repõe os arquivos. O que foi criado depois da cópia continua na pasta: um arquivo que você apagou de propósito volta, e nenhum arquivo novo é removido.

Se um arquivo estiver bloqueado, for somente leitura ou tiver um link no caminho, nada muda e o Tino diz qual é. Se o app for fechado no meio da troca dos arquivos, ele termina a restauração ao abrir de novo. Se não conseguir, abre com um aviso: restaure uma das cópias para resolver. A marcada **Antes da restauração que parou** tem os estudos como estavam antes da primeira tentativa. Se você estudou entre uma tentativa e outra, isso está na cópia **Antes de restaurar** mais recente.

As cópias cobrem arquivo apagado, estragado ou uma edição infeliz. Elas ficam no mesmo computador, então **não protegem contra perda do disco**. Para isso, copie a pasta dos estudos para outro lugar.

## Consultar a privacidade

Abra **Privacidade** no pé da barra lateral. O aviso resume o que fica na pasta dos estudos, o que é enviado ao Claude e quando o Tino consulta a web.

Os arquivos de estudo ficam na pasta dos estudos. O orientador, a correção e a autoria enviam ao Claude os dados necessários para a tarefa. A pesquisa e a consulta de títulos dos links guardados acessam a web. Em **Rumo**, a pesquisa usa só o texto que você confere antes. Para ver os detalhes por tipo de dado, abra **Ver o mapa completo** no aviso ou consulte o [mapa de privacidade](mapa-privacidade.md).

## Perguntas frequentes

As dúvidas mais comuns estão nas [perguntas frequentes](perguntas-frequentes.md).
