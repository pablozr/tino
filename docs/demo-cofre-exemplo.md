# Demo com um cofre fictício

Veja uma sessão do Tino no navegador com perfil, plano, curso, aulas e revisões já preparados. O orientador e o corretor de teste funcionam sem login no Claude ou chamadas a modelos. Na conversa, o tutor de teste devolve uma resposta fixa e não cria material novo.

## Preparar

Use Node.js 24.15 ou mais recente. Em uma cópia limpa do repositório, abra o terminal na raiz e rode os comandos em ordem. O último fica aberto enquanto você usa a demo.

```sh
npm ci
node scripts/dev-sample.ts
npm run build -w @tino/web
node packages/server/src/main.ts --port 48157 --data-dir .cache/vault-exemplo --web-dist apps/web/dist --log-dir .cache/demo-logs --index-file .cache/demo-index.sqlite --engine-preference-dir .cache/demo-preferencia --rebuild-index --tutor fake
```

Abra [a demo no navegador](http://127.0.0.1:48157/). O cofre, o índice, os logs e a preferência de modelo da demo ficam em `.cache` nessa cópia. Se a porta estiver ocupada, troque `48157` no comando e no endereço.

## Percorrer as telas

Os prints abaixo saíram deste roteiro, com o cofre fictício e o tutor de teste. A data e a hora na tela mudam conforme o dia em que você roda a demo. Os prints da tela inicial são de antes de ela se chamar **Agora** e ainda mostram a lista **Sessão de hoje**, que saiu.

1. **Aula.** Na lateral, abra **Sistemas distribuídos**, clique na aula 4, **Replicação**, e em **Começar**. **Agora** propõe outra ordem: primeiro a revisão, depois reler a aula 02, em que há um erro. Na aula, leia o exemplo da Loja Aurora.

   ![Tela inicial com a revisão e a aula 04 de Replicação com líder](demo-cofre-exemplo/01-hoje.png)

   ![Aula Replicação com líder com o exemplo da Loja Aurora](demo-cofre-exemplo/02-aula-exemplo.png)

2. **Exercício.** Em **Nesta aula**, abra **Exercício: Decidir**. O exercício fica na mesma página, logo abaixo do exemplo. Escolha **Confirmar depois de gravar no líder e em pelo menos uma réplica elegível**. Em **Por quê?**, escreva “A réplica elegível já guardou a escrita e consegue preservá-la ao assumir”. Clique em **Acho que sei**, confira a correção e clique em **Concluir aula**, no fim da página. O Tino volta sozinho a **Agora**, com a aula marcada como feita.

   ![Exercício com a opção escolhida e o porquê escrito](demo-cofre-exemplo/03-exercicio-resposta.png)

   ![Correção do exercício com nota 100 e o botão Concluir aula](demo-cofre-exemplo/04-exercicio-correcao.png)

   ![Tela inicial depois da aula, com a aula 04 marcada como feita](demo-cofre-exemplo/05-hoje-depois-da-aula.png)

3. **Revisão.** Em **Agora**, clique em **Começar a revisão**. No primeiro cartão, escolha **A réplica promovida pode não ter a escrita confirmada**, clique em **Acho que sei** e em **Próximo cartão**. Nos dois cartões de texto, escreva “A réplica ainda não aplicou todas as escritas aceitas pelo líder” e “O cliente espera a réplica lenta e percebe mais latência”, nessa ordem. Envie cada resposta com **Acho que sei**. Os cartões de texto são corrigidos no fim: depois de **Acho que sei**, o Tino passa sozinho ao cartão seguinte, sem **Próximo cartão**. Confira **Revisão concluída**, com três cartões. Uma correção em texto pode aparecer como pendente por alguns instantes.

   ![Primeiro cartão da revisão com a escolha certa](demo-cofre-exemplo/06-revisao-cartao-1.png)

   ![Cartão de texto com a resposta escrita](demo-cofre-exemplo/07-revisao-cartao-texto.png)

   ![Revisão concluída com três cartões](demo-cofre-exemplo/08-revisao-concluida.png)

4. **Conversa.** Clique em **Voltar a Agora**, abra **Conversar** e envie “O que é atraso de replicação?”. A resposta começa com **Modo de teste** e mostra tabela, destaque, diagrama e ilustração de exemplo. O conteúdo é fixo e não fala de replicação. A linha **Alterou · Ação de exemplo (modo de teste)** também é só exemplo e não muda nada no cofre.

   ![Conversa com a pergunta e o começo da resposta de teste](demo-cofre-exemplo/09-conversa-resposta.png)

   ![Fim da resposta de teste com diagrama e ilustração](demo-cofre-exemplo/10-conversa-resposta-fim.png)

Pare o servidor com **Ctrl+C**. Para repetir do início, rode novamente `node scripts/dev-sample.ts` e o comando do servidor. O gerador substitui o cofre fictício em `.cache/vault-exemplo`, incluindo o progresso e a conversa da demo.
