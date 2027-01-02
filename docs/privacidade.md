# Privacidade

[English](privacy.md)

Seus estudos ficam no seu computador. Só o que a tarefa precisa vai para o modelo que você escolheu: o Claude ou, no piloto, o Codex.

## O que fica só no computador

- **Estudos.** Por padrão, ficam em `C:\Users\<seu usuário>\Documents\Tino`: cursos, aulas, perfil, plano, progresso, revisões e conversas. A pasta fica fora da pasta do programa, então atualizar ou desinstalar o Tino não apaga o que você estudou.
- **Índice.** Fica em `%LOCALAPPDATA%\Tino\index`. É uma cópia em SQLite, usada para busca e histórico, e pode ser reconstruída a partir dos estudos.
- **Cópias de segurança.** Uma cópia diária da pasta dos estudos fica em `%LOCALAPPDATA%\Tino\backups`, com todo o conteúdo dela, conversas inclusive. Apagar algo dos estudos não apaga o que já está nas cópias: elas saem pela rotação (7 diárias, 4 semanais e, de antes de restaurar, pelo menos todas as dos últimos 7 dias e 5 mais antigas), e cópias maiores ficam se a pasta encolher muito. Para apagar na hora, apague a pasta `backups`. Desinstalar o app não a remove.
- **Logs de uso.** Ficam em `%LOCALAPPDATA%\Tino\logs` e guardam só dados técnicos de uso, sem o texto dos seus estudos.
- **Diagnóstico do app.** Fica em `%APPDATA%\Tino\diagnostics`, no arquivo `server.log`. Guarda a hora em UTC, o estado do servidor local e o motivo técnico quando a tela cai ou trava, como `renderer unresponsive` ou `renderer crashed`. Mantém até cinco arquivos de 1 MB cada, contando o atual, e não guarda mensagens do aluno, senhas nem conteúdo do estudo.
- **Preferências.** O provedor escolhido e o idioma ficam em dois arquivos pequenos em `%LOCALAPPDATA%\Tino`.
- **Perfil do piloto Codex.** O login do piloto do Codex fica na pasta `%LOCALAPPDATA%\Tino\codex-pilot`, separada do perfil padrão do Codex. O comando de login do piloto é o que aparece em **Configurações > Provedores**; o Tino não lê nem copia esse login.
- **Tela e servidor local.** A tela fala com um servidor no próprio computador, em `127.0.0.1`. O Tino não sincroniza a pasta inteira com um serviço.

No app instalado, **Configurações > Sobre** tem **Abrir pasta dos estudos** e **Abrir pasta de logs**; o segundo botão abre a pasta de diagnóstico.

Se você colocar a pasta dos estudos em um serviço de sincronização ou de backup, esse serviço pode copiar os arquivos por conta própria.

No Claude, o login é feito pelo Claude Code. No piloto do Codex, o login é o da sua conta ChatGPT, feito no perfil isolado `%LOCALAPPDATA%\Tino\codex-pilot` com o comando que **Configurações > Provedores** mostra (por exemplo, `$env:CODEX_HOME = "$env:LOCALAPPDATA\Tino\codex-pilot"; codex login` no PowerShell). O `codex login` comum entra no perfil padrão do Codex e não vale para o piloto. O Tino não guarda sua senha nem chave de API: usa o login que está nesse perfil.

## O que vai para o Claude ou o Codex

Em cada conversa, o Tino envia ao modelo:

- a sua mensagem;
- até 12 mensagens recentes daquela conversa;
- na conversa geral, enquanto a de hoje ainda é curta, até 6 mensagens do fim do último dia em que houve conversa;
- na conversa geral, o andamento do estudo em foco e, se você escolheu uma direção em **Rumo**, o título dela, suas respostas sobre trabalho, objetivo, o que pesa e minutos por semana, e o teste; a região e o texto de post não vão;
- o contexto da tarefa, como o estudo em foco, a aula em foco, links guardados, trechos do histórico e erros recorrentes.

Quando a resposta precisa de mais dados, o orientador lê os arquivos locais por ferramentas. Nesse caso, também vão para o modelo o perfil, o plano, o texto de uma aula consultada, inclusive exercício e gabarito quando for a hora, a resposta que você já enviou com a nota e a correção, e resultados de busca com título, trecho e caminho relativo. A pasta dos estudos inteira não é enviada.

Se você pedir uma pesquisa, os termos de busca e as páginas acessadas vão para a web. O mesmo acontece, sem você pedir, quando o Tino escreve uma aula sobre algo que muda, como lei, preço ou versão de ferramenta. A consulta do título de um link guardado também acessa o site público. Para avisar de versões novas do Claude Code e do Codex, o Tino consulta o registro público do npm, sem enviar dados seus.

Em **Rumo**, a pesquisa só começa quando você clica em **Pesquisar**. O Claude recebe a data de hoje e os textos que a tela mostra para você conferir: o que você faz, o que quer mudar, o que pesa na escolha, os minutos por semana e, se você preencher, a região e o texto de um post. Com base neles, o Claude faz buscas e abre páginas na web, então trechos do que você escreveu podem aparecer nos termos de busca. Seu perfil não entra na pesquisa. O Tino recusa um texto com e-mail, mas não reconhece nomes de pessoas nem de empresas: tire-os antes de pesquisar. Em **Ver o que mudou**, também vai um resumo do rumo anterior: a data, as direções, a escolhida e os endereços das fontes. A tela mostra esse resumo antes. Se você escolher uma direção, o curso é criado como qualquer outro, e essa etapa envia seu perfil ao Claude.

No piloto do Codex, só o chat pode usar o Codex. Ele recebe o mesmo contexto da conversa, roda com ferramentas de leitura e sem busca na web, e usa o login da sua conta ChatGPT. As outras tarefas continuam no Claude.

As tarefas fora do chat também enviam o que precisam. A geração da sessão recebe o estado do estudo. A criação de curso e de aula recebe o perfil, o plano e o material das aulas anteriores. A correção de uma resposta escrita recebe o enunciado, o contexto, os critérios e a sua resposta, além dos padrões de erro recorrentes do estudo, até 30 rótulos. Quando o exercício tem uma pergunta sobre o seu raciocínio e você responde, também vão para o corretor os passos do raciocínio, a pergunta feita e a sua segunda resposta; se você pular a pergunta, o corretor não é chamado de novo. A segunda resposta não muda a nota. A conferência de uma alternativa marcada é feita no próprio computador.

## Os logs não têm conteúdo de estudo

Os registros de uso guardam dados técnicos: papel do agente, modelo, versão do prompt, tokens, custo estimado, tempo, nome das ferramentas, tamanho dos resultados e o desfecho. Não guardam o texto das suas mensagens, das aulas, das respostas ou dos prompts, nem o conteúdo dos argumentos ou dos resultados das ferramentas. O diagnóstico do app também não guarda esse conteúdo: só a hora, o estado do servidor e o motivo técnico de uma falha da tela.

## Telemetria

O Tino não envia telemetria por padrão.

O Langfuse não faz parte desta versão do Tino. Existe uma proposta em aberto no PR #67, fora do app.

## Onde conferir

O [mapa de privacidade](mapa-privacidade.md) lista cada tipo de dado com os arquivos do código que mostram quando ele fica no computador e quando sai.
