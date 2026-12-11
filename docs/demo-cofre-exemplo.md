# Demo com um cofre fictício

Veja uma sessão do Tino no navegador com perfil, plano, curso, aulas e revisões já preparados. O orientador e o corretor de teste funcionam sem login no Claude ou chamadas a modelos. Na conversa, o tutor de teste devolve uma resposta fixa e não cria material novo.

## Preparar

Use Node.js 24.15 ou mais recente. Em uma cópia limpa do repositório, abra o terminal na raiz e rode os comandos em ordem. O último fica aberto enquanto você usa a demo.

```sh
npm ci
node scripts/dev-sample.ts
npm run build -w @tino/web
node packages/server/src/main.ts --port 48157 --data-dir .cache/vault-exemplo --web-dist apps/web/dist --log-dir .cache/demo-logs --index-file .cache/demo-index.sqlite --rebuild-index --tutor fake
```

Abra [a demo no navegador](http://127.0.0.1:48157/). O cofre, o índice e os logs da demo ficam em `.cache` nessa cópia. Se a porta estiver ocupada, troque `48157` no comando e no endereço.

## Percorrer as telas

1. **Aula.** Na lateral, abra **Hoje**. Clique na linha **Replicação com líder** marcada como **Aula 04**. A outra linha, **Revisão: Replicação com líder**, abre os cartões. Na aula, leia o exemplo da Loja Aurora.
2. **Exercício.** Em **Nesta aula**, abra **Exercício: Decidir**. Escolha **Confirmar depois de gravar no líder e em pelo menos uma réplica elegível**. Em **Por quê?**, escreva “A réplica elegível já guardou a escrita e consegue preservá-la ao assumir”. Clique em **Acho que sei**, confira a correção e clique em **Concluir aula**.
3. **Revisão.** De volta a **Hoje**, abra **Revisão: Replicação com líder**. No primeiro cartão, escolha **A réplica promovida pode não ter a escrita confirmada**, clique em **Acho que sei** e em **Próximo cartão**. Nos dois cartões de texto, escreva “A réplica ainda não aplicou todas as escritas aceitas pelo líder” e “O cliente espera a réplica lenta e percebe mais latência”, nessa ordem. Envie cada resposta com **Acho que sei**. Confira **Revisão concluída**, com três cartões. Uma correção em texto pode aparecer como pendente por alguns instantes.
4. **Conversa.** Clique em **Voltar ao Hoje**, abra **Conversa** e envie “O que é atraso de replicação?”. A resposta começa com **Modo de teste** e mostra tabela, destaque e diagramas de exemplo.

Pare o servidor com **Ctrl+C**. Para repetir do início, rode novamente `node scripts/dev-sample.ts` e o comando do servidor. O gerador substitui o cofre fictício em `.cache/vault-exemplo`, incluindo o progresso e a conversa da demo.
