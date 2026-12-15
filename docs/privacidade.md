# Privacidade

Seus estudos ficam no seu computador. Só o que a tarefa precisa vai para o modelo que você escolheu: o Claude ou, no piloto, o Codex.

## O que fica só no computador

- **Estudos.** Por padrão, ficam em `C:\Users\<seu usuário>\Documents\Tino`: cursos, aulas, perfil, plano, progresso, revisões e conversas. A pasta fica fora da pasta do programa, então atualizar ou desinstalar o Tino não apaga o que você estudou.
- **Índice.** Fica em `%LOCALAPPDATA%\Tino\index`. É uma cópia em SQLite, usada para busca e histórico, e pode ser reconstruída a partir dos estudos.
- **Logs.** Ficam em `%LOCALAPPDATA%\Tino\logs` e guardam só dados técnicos de uso, sem o texto dos seus estudos.
- **Preferências.** O provedor escolhido e o idioma ficam em dois arquivos pequenos em `%LOCALAPPDATA%\Tino`.
- **Tela e servidor local.** A tela fala com um servidor no próprio computador, em `127.0.0.1`. O Tino não sincroniza a pasta inteira com um serviço.

Se você colocar a pasta dos estudos em um serviço de sincronização ou de backup, esse serviço pode copiar os arquivos por conta própria.

No Claude, o login é feito pelo Claude Code. No piloto do Codex, o login é o da sua conta ChatGPT. O Tino não guarda sua senha nem chave de API: usa o login que já existe na máquina.

## O que vai para o Claude ou o Codex

Em cada conversa, o Tino envia ao modelo:

- a sua mensagem;
- até 12 mensagens recentes daquela conversa;
- o contexto da tarefa, como o estudo em foco, a aula em foco, links guardados, trechos do histórico e erros recorrentes.

Quando a resposta precisa de mais dados, o orientador lê os arquivos locais por ferramentas. Nesse caso, também vão para o modelo o perfil, o plano, o texto de uma aula consultada, inclusive exercício e gabarito quando for a hora, e resultados de busca com título, trecho e caminho relativo. O cofre inteiro não é enviado.

Se você pedir uma pesquisa, os termos de busca e as páginas acessadas vão para a web. A consulta do título de um link guardado também acessa o site público.

No piloto do Codex, só o chat pode usar o Codex. Ele recebe o mesmo contexto da conversa, roda com ferramentas de leitura e sem busca na web, e usa o login da sua conta ChatGPT. As outras tarefas continuam no Claude.

As tarefas fora do chat também enviam o que precisam. A geração da sessão recebe o estado do estudo. A criação de curso e de aula recebe o perfil, o plano e o material das aulas anteriores. A correção de uma resposta escrita recebe o enunciado, o contexto, os critérios e a sua resposta. A conferência de uma alternativa marcada é feita no próprio computador.

## Os logs não têm conteúdo de estudo

Os registros de uso guardam dados técnicos: papel do agente, modelo, versão do prompt, tokens, custo estimado, tempo, nome das ferramentas, tamanho dos resultados e o desfecho. Não guardam o texto das suas mensagens, das aulas, das respostas ou dos prompts, nem o conteúdo dos argumentos ou dos resultados das ferramentas.

## Telemetria

O Tino não envia telemetria por padrão.

Existe uma integração opcional com o Langfuse, ainda não ligada e em proposta no PR #67. Ela só envia dados quando as chaves `LANGFUSE_PUBLIC_KEY` e `LANGFUSE_SECRET_KEY` estão configuradas no ambiente. Sem as chaves, nada sai. Quando ligada, cada execução vira um trace com o papel do agente, o modelo, a versão do prompt, o tempo e os tokens de cada ferramenta, e o custo. O texto de entrada e de saída vai mascarado, sem os argumentos e os retornos das ferramentas. A retenção ainda está em decisão.

## Onde conferir

O [mapa de privacidade](mapa-privacidade.md) lista cada tipo de dado com os arquivos do código que mostram quando ele fica no computador e quando sai.
