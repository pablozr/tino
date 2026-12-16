# Primeiros passos

[English](getting-started.md)

Em poucos minutos você entra no Claude, cria seu primeiro estudo na conversa e faz a revisão do dia. Os exemplos abaixo usam um assunto e um tempo de exemplo. Use os seus.

## 1. Entre no Claude

O Tino usa o login do Claude Code, da sua assinatura. Na primeira vez, abra o Terminal, execute:

```bash
claude auth login
```

Entre com a conta da sua assinatura e volte para o Tino. Se você já entrou antes, pode pular esta etapa.

Em **Configurações → Provedores**, escolha **Conferir login**. Na conversa, o seletor salva sua preferência de provedor, modelo e esforço. Por padrão, a conversa usa o modelo configurado do Claude. Para aplicar a preferência salva, inicie o servidor com `VITE_TINO_ENGINE_PICKER=1`. Para usar o Codex, ative também o piloto, que vale só para a conversa e vem desligado. Veja [Provedores e modelos](../README.md#providers-and-models) (em inglês).

![A tela Conversa explica o login do Claude Code e pede o assunto e o tempo por dia](design/prints/primeiros-passos/01-entrar-no-claude.png)

## 2. Conte o que quer estudar e quanto tempo tem por dia

Na caixa de mensagem, escreva o assunto e o tempo que você tem por dia. Por exemplo: "Quero aprender sistemas distribuídos. Tenho 20 minutos por dia." Quanto mais claro o assunto e o tempo, melhor o plano.

![A caixa de mensagem com o assunto e o tempo por dia preenchidos](design/prints/primeiros-passos/02-primeira-conversa.png)

## 3. O primeiro estudo nasce na conversa

Envie a mensagem. O orientador monta o primeiro curso, escolhe por onde começar e deixa a primeira sessão pronta. Responda às perguntas que ele fizer. O curso aparece na barra lateral, e os próximos passos ficam na tela Hoje.

![A conversa com a resposta do orientador e o primeiro curso criado](design/prints/primeiros-passos/03-primeiro-estudo.png)

## 4. Veja o dia na tela Hoje

Abra Hoje. A sessão do dia mostra quanto tempo vai levar e a ordem: primeiro a revisão, depois a próxima aula. Clique em Começar.

![A tela Hoje com a sessão do dia, a revisão e a próxima aula](design/prints/primeiros-passos/04-tela-hoje.png)

Se ainda não houver estudo, a tela Hoje explica que o primeiro estudo nasce na conversa, e o botão Criar meu primeiro estudo leva para lá.

## 5. Faça a revisão do dia

A revisão traz cartões do que você já aprendeu. Escolha uma resposta e diga quanta certeza você tem. O Tino confere a resposta e, no fim, mostra o resumo do dia.

![A revisão do dia com um cartão de seleção e as opções de certeza](design/prints/primeiros-passos/05-revisao-do-dia.png)

Pronto. No dia seguinte, a tela Hoje mostra a próxima sessão.

Para usar o Tino só com teclado, com o Narrador do Windows ou com o alto contraste, veja [Acessibilidade](acessibilidade.md).
