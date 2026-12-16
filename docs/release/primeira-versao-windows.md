# Primeira versão Windows do Tino (rascunho)

![tino](tino-topo.svg)

> **Rascunho para o Pablo revisar.** Versão proposta: **0.1.0**. Nada foi publicado: não há tag, release nem download. O número e o nome dos arquivos podem mudar antes da publicação. Esta versão inclui a atualização automática, a interface, o instalador e os guias principais em português e inglês.

## O que é o Tino

O Tino é um orientador de estudos para Windows. Ele fica na bandeja, monta a sessão do dia (as revisões que venceram e a próxima aula) e conversa com você sobre o que está estudando.

- Você diz o assunto e o tempo por dia. O orientador faz a entrevista inicial, monta o plano e escreve os estudos e as aulas em Markdown.
- A aula tem explicação, exemplos, exercício com rubrica, cartões de revisão, diagramas e fórmulas.
- O exercício é corrigido por um corretor separado, com a rubrica definida antes da resposta (os critérios de correção); a nota vem com o trecho que a sustenta.
- A revisão volta aos cartões em intervalos que aumentam quando você acerta.
- A **Trilha** mostra o mapa dos conceitos, e o **Quadro** guarda links e ideias para depois.
- Seus estudos ficam em arquivos no seu computador, na pasta Documentos. O caminho padrão é `%USERPROFILE%\Documents\Tino`. O Tino não tem conta própria nem cobra assinatura: o orientador, a correção e a pesquisa usam a internet e o login do Claude Code da sua assinatura.

## Capturas

![Primeira abertura em Conversa, com o convite para contar o que quer estudar e quanto tempo tem por dia, a orientação para entrar no Claude Code e o aviso de que o Claude ainda não está conectado](capturas-primeira-versao/01-tela-inicial.png)

*Primeira abertura em Conversa: conte o que quer estudar e o tempo por dia.*

![Conversa sobre replicação, com o estudo Sistemas distribuídos e a primeira aula, Replicação, criados](capturas-primeira-versao/02-conversa.png)

*Conversa sobre replicação, com a criação do estudo e da primeira aula.*

![Configurações com o idioma em Português, Claude conectado pela assinatura, Codex não conectado e o Sobre com o Tino 0.1.0, o selo Instalador, Procurar atualização e os botões para abrir as pastas dos estudos e de logs](capturas-primeira-versao/03-configuracoes.png)

*Configurações com o idioma, os provedores e o Sobre com a versão instalada e a conferência de atualização.*

## Como instalar

1. Baixe `Tino-Setup-0.1.0.exe` na página da versão, quando ela for publicada.
2. O SmartScreen pode avisar que o programa não tem assinatura digital. Se você baixou do repositório oficial do Tino, escolha continuar.
3. A instalação é para o seu usuário do Windows. Abra o Tino pelo menu Iniciar.
4. Com o Smart App Control ligado, o instalador e o app que ele instala são bloqueados: baixe `Tino-0.1.0-win.zip`, extraia para uma pasta em que você possa gravar e abra `Tino.exe`. O zip só passa porque mantém o `electron.exe` original; o ícone e as propriedades mostram Electron.
5. Para o orientador, a correção e a pesquisa de verdade, instale o Claude Code e entre com a conta da sua assinatura:

   ```bash
   claude auth login
   ```

O passo a passo com telas está em [Primeiros passos](../primeiros-passos.md). Se algo falhar, veja [Solução de problemas](../solucao-de-problemas.md).

## O que vem nesta versão

- **Instalador em português e inglês, por usuário**, com atalho e desinstalador; o app também sai como zip portátil para o Smart App Control. O instalador segue o idioma de exibição do Windows, não a região: em Windows em português, inclusive português de Portugal, mostra "Instalação do Tino"; em outros idiomas, como inglês ou espanhol, mostra "Tino Setup".
- **Tino na bandeja e primeira abertura**: fechar a janela só oculta; para encerrar, use **Sair**. O app segue o idioma salvo; sem idioma salvo, a primeira abertura escolhe pela mesma regra do instalador: numa instalação nova, fica em português se o Windows estiver em português (inclusive português de Portugal) e em inglês nos demais idiomas; quem já tem estudos continua em português. A bandeja, o aviso de tela caída e as páginas de abertura seguem a mesma regra. Em inglês, o menu da bandeja traz **Try to reconnect the server** e **Quit**.
- **Barra de título integrada**: o título e a data da tela ficam na barra da janela, com os botões nativos do Windows.
- **Sessão do dia em Hoje**, com as revisões vencidas e a próxima aula.
- **Estudos como conversas**: cada estudo tem a própria conversa, separada da conversa geral.
- **Orientador** com a conta do Claude Code: entrevista, plano, estudos e aulas.
- **Interface, respostas e opção de idioma**: as telas ficam em português ou inglês, e a opção em **Configurações > Idioma** já vem ligada por padrão. Dá para escolher **Português** ou **English** a qualquer momento, e as telas mudam na hora; cursos, aulas e conversas que já existem ficam no idioma em que foram escritos. Orientador, correção e pesquisa respondem em português ou inglês conforme o idioma do app; aula e mapa de um curso que já existe seguem o idioma desse curso.
- **Correção separada** com rubrica (os critérios de correção, definidos antes da resposta) e evidência, pergunta sobre o raciocínio e calibração de confiança (a comparação entre a certeza que você marca e os acertos).
- **Revisão espaçada** com cartões de seleção e de texto.
- **Trilha** com mapa de conceitos, erros frequentes e calibração, que compara a certeza que você marca com os acertos.
- **Quadro** com Guardado, A fazer, Esta semana e Feito; links guardados com o título da página.
- **Leitura das aulas**: diagramas Mermaid e ilustrações, fórmulas em MathML para o Narrador, índice "Nesta aula" e código colorido.
- **Acessibilidade**: caminho do dia só com teclado, Narrador do Windows e alto contraste, com [guia próprio](../acessibilidade.md).
- **Configurações** com a versão instalada, a conferência de atualização e o estado do login de cada provedor.
- **Abrir pastas**: botões para abrir a pasta dos estudos e a pasta de logs pelas Configurações.
- **Atualização automática**: o Tino instalado confere se há versão nova ao abrir e a cada 4 horas, baixa em segundo plano e instala quando você sai pelo **Sair** no ícone perto do relógio, com o **Quadro** ou as **Configurações** abertos. Se o download falhar ou chegar corrompido, o Tino recusa, continua na versão atual e tenta de novo na próxima checagem. Atividade em andamento ou outra tela aberta também adiam a instalação para a próxima saída.
- **Atualização no zip portátil**: o zip não se atualiza sozinho; ele só avisa quando há versão nova.
- **Conferir os arquivos baixados**: a página da versão publica `SHA256SUMS.txt` com as somas SHA-256 do instalador e do zip para conferir o download; o atualizador continua conferindo a integridade (sha512) dos próprios downloads e recusa arquivo corrompido.
- **Notas em português e arquivos da versão**: a página da versão sai com as notas em português, geradas a partir dos PRs juntados, e cinco anexos: o instalador `.exe`, o `.exe.blockmap`, o `latest.yml`, o zip portátil e o `SHA256SUMS.txt`.
- **Log de diagnóstico rotativo**: o Tino instalado guarda o estado do servidor local e o motivo técnico de falha da tela (por exemplo, `renderer crashed` ou `renderer unresponsive`) em `%APPDATA%\Tino\diagnostics\server.log`, sem mensagens do aluno, senhas ou conteúdo do estudo, e mantém até cinco arquivos de 1 MB cada, contando o atual.
- **Seletor de provedor, modelo e esforço** na caixa de mensagem; a escolha fica salva. Com zoom de 200%, o seletor cabe na janela, recalcula a altura quando a janela muda ou chega um aviso no topo e mantém a opção com foco visível.
- **Avisos claros** quando o Claude não está conectado, quando o servidor não sobe (com **Tentar de novo**) e quando uma tela está vazia ou carregando.
- **Aviso de tela caída ou travada**: se a tela do Tino cair ou parar de responder, o app mostra um aviso nativo com **Recarregar** e **Fechar** (encerra o Tino). Em queda, **Recarregar** recarrega a tela no mesmo servidor, sem reiniciá-lo; em travamento, derruba a tela presa e a recarrega num processo de tela novo, também sem reiniciar o servidor. Alterações não salvas podem ser perdidas. Conferido no app instalado em português e inglês (#282, #283): **Recarregar** manteve o mesmo servidor, a tela voltou a responder, e **Fechar** encerrou o Tino sem processos.
- **Uso sem internet**: sem conexão, o app abre, Hoje e as aulas locais continuam disponíveis, e a Conversa avisa "Sem internet. Você pode continuar escrevendo e enviar quando a conexão voltar." O envio acontece quando você manda a mensagem com a conexão de volta.
- **Documentação em português e inglês**: [Primeiros passos](../primeiros-passos.md), [Uso](../uso.md), [Solução de problemas](../solucao-de-problemas.md), [Privacidade](../privacidade.md), [Perguntas frequentes](../perguntas-frequentes.md), [Acessibilidade](../acessibilidade.md) e [Glossário](../glossario.md) em português; [Getting started](../getting-started.md), [FAQ](../faq.md), [Privacy](../privacy.md), [Troubleshooting](../troubleshooting.md), [Privacy map](../privacy-map.md) e [Glossary](../glossary.md) também em inglês. Uso, Acessibilidade, Glossário e as demais páginas seguem em português.

## Limites conhecidos

- **Sem assinatura digital.** O SmartScreen pode avisar; com o Smart App Control ligado, o instalador e o app que ele instala são bloqueados. O caminho é o zip portátil, que só passa porque mantém o `electron.exe` original: o ícone e as propriedades mostram Electron.
- **Orientador, correção e pesquisa usam a internet e o login do Claude Code** da sua assinatura. Sem conexão, o app abre, Hoje, as aulas locais e os estudos continuam disponíveis, e a Conversa avisa "Sem internet. Você pode continuar escrevendo e enviar quando a conexão voltar."; o envio só acontece com a conexão de volta.
- **O seletor salva a escolha, mas o chat ainda usa o modelo configurado no servidor.** O Codex aparece como provedor, com o piloto desligado.
- **O alto contraste foi conferido por emulação** do Chrome nos temas claro e escuro, não com os temas reais do Windows nem no app desktop; falta a conferência manual.
- **Esta versão não lê os seus repositórios nem permite contestar notas.** A leitura de repositórios, para evidência de projetos, depende de decisões e de testes que ainda não foram feitos; a contestação de nota também não está disponível.
- **Não há release publicada.** Este texto é um rascunho.

## O que ainda não entrou (em revisão)

- **Aviso de versão nova no zip portátil (#297):** o zip portátil ainda não consegue avisar quando há versão nova; o ajuste está em revisão. Quando entrar, a linha sobre o zip acima passa a valer e esta pode sair.

## Decisões para o Pablo antes de publicar

- Confirmar a versão `0.1.0` e os nomes dos arquivos.
- Dizer se o aviso do SmartScreen precisa de um texto próprio na página da versão.

## Fontes

Só PRs já juntados na main: #201, #203, #204, #205, #206, #208, #210, #212, #214, #216, #218, #219, #220, #221, #224, #225, #226, #227, #228, #229, #230, #232, #233, #234, #236, #237, #238, #239, #240, #241, #242, #269, #270, #271, #272, #274, #277, #278, #280, #281, #282, #283, #292, #294 e #296.
