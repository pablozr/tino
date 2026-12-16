# Perguntas frequentes

[English](faq.md)

Respostas curtas para as dúvidas mais comuns. Cada resposta aponta a página com o detalhe.

## Preciso de conta para usar o Tino?

Para o orientador de verdade, sim: o Tino usa o login do Claude Code, da sua assinatura. No piloto, o chat também pode usar o Codex, com a conta ChatGPT. A [demonstração](demo-cofre-exemplo.md) com dados fictícios e orientador falso funciona sem conta.

## O Tino custa algo?

Não. O Tino é gratuito e de código aberto, com licença MIT. Ele não tem conta, assinatura nem cobrança próprias: o orientador usa a assinatura do Claude que você já tem ou, no piloto, a conta ChatGPT. A [demonstração](demo-cofre-exemplo.md) funciona sem conta.

## O Tino funciona sem internet?

O orientador, a correção e a pesquisa usam o modelo pela internet. A conferência de uma alternativa marcada é feita no próprio computador. Sem conexão, a atualização também não baixa, e o Tino tenta de novo na próxima checagem. Seus estudos continuam no computador. [Solução de problemas](solucao-de-problemas.md#a-atualização-falhou)

## Onde ficam meus estudos?

Em `C:\Users\<seu usuário>\Documents\Tino`, fora da pasta do programa. O índice, os logs, a preferência de provedor e o idioma ficam em `%LOCALAPPDATA%\Tino`. [Privacidade](privacidade.md#o-que-fica-só-no-computador)

## Como mudo o idioma?

Em **Configurações**, na seção **Idioma**, escolha **Português** ou **English**. As telas mudam na hora. Os cursos, as aulas e as conversas que você já tem ficam no idioma em que foram escritos.

## Como desinstalo o Tino?

Com o instalador, abra **Configurações do Windows → Aplicativos → Tino** e escolha **Desinstalar**. Com o zip portátil, apague a pasta do programa. Nos dois casos, seus estudos ficam: cursos, aulas, revisões e conversas continuam na pasta dos estudos. [Atualizar e desinstalar](uso.md#atualizar-e-desinstalar)

## Como o Tino se atualiza?

Numa versão com o atualizador, o instalador confere ao abrir e a cada 4 horas, baixa em segundo plano e instala quando você sai pelo **Sair**, com o **Quadro** ou as **Configurações** abertos; se uma tentativa falhar, ele tenta de novo na próxima checagem. O zip portátil só avisa da versão nova. Esses avisos, a consulta periódica e a nova tentativa só valem nas versões que já incluírem o atualizador; nas anteriores, baixe o instalador novo. [Atualizar e desinstalar](uso.md#atualizar-e-desinstalar)

## O Windows avisou que o app não é seguro. E agora?

O Tino não tem assinatura digital, então o SmartScreen pode avisar. Se você baixou do repositório oficial, pode continuar. Com o Smart App Control ligado, o instalador é bloqueado: use o zip portátil. [Solução de problemas](solucao-de-problemas.md#o-windows-avisa-ou-bloqueia-o-app)

## O app não abre ou diz que a porta está ocupada

Feche o programa que usa a porta e clique em **Tentar de novo**. Na falha de inicialização, saia pelo **Sair** no ícone perto do relógio e abra o Tino de novo. [Solução de problemas](solucao-de-problemas.md#o-app-não-abre-ou-avisa-que-a-porta-está-ocupada)

## Meus dados são enviados para a internet?

Só o que a tarefa precisa vai para o Claude ou o Codex: a sua mensagem, até 12 mensagens recentes da conversa e o contexto da tarefa. O cofre inteiro não é enviado. Os logs não têm o texto dos estudos, e o Tino não envia telemetria por padrão. [Privacidade](privacidade.md)

## O que é estudo, curso, aula e sessão?

**Estudo** é o assunto que você aprende; **curso** é o mesmo estudo nos arquivos e no código; **aula** é uma unidade do estudo; **sessão** é o conjunto de atividades do dia. O [glossário](glossario.md) explica todos os termos.

## Que provedor e modelo estou usando?

Em **Configurações**, na seção **Provedores**, você vê o estado de cada um. O seletor de provedor, modelo e esforço fica na caixa de mensagem da conversa, e a escolha fica salva. [Uso](uso.md)

## Como faço o Narrador ler as fórmulas?

As fórmulas são desenhadas em MathML, e o Narrador lê a estrutura, não o LaTeX. [Ler e escrever fórmulas nas aulas](uso.md#ler-e-escrever-fórmulas-nas-aulas)

## Onde ficam os logs?

Os logs técnicos de uso ficam em `%LOCALAPPDATA%\Tino\logs`; os diagnósticos do servidor, em `%APPDATA%\Tino\diagnostics`. Os dois guardam só dados técnicos, sem o texto dos estudos. O log rotativo de diagnóstico só vale nas versões que o incluírem. [Privacidade](privacidade.md#os-logs-não-têm-conteúdo-de-estudo) e [Solução de problemas](solucao-de-problemas.md#onde-ficam-os-estudos-e-os-logs)

## Como começo?

O guia [Primeiros passos](primeiros-passos.md) mostra entrar no Claude, a primeira conversa, o primeiro estudo, a tela Hoje e a revisão do dia.
