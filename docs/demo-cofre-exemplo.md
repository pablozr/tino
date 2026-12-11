# Demo com um cofre fictício

Veja uma sessão do Tino no navegador com dados de exemplo. O servidor usa o orientador e o corretor de teste, sem chamar modelos nem pedir login no Claude.

## Preparar

Em uma cópia limpa do repositório, abra o terminal na raiz. Use Node.js 24.15 ou mais recente. Rode os comandos em ordem. O último fica aberto enquanto você usa a demo.

```sh
npm ci
node scripts/dev-sample.ts
npm run build -w @tino/web
node packages/server/src/main.ts --port 48157 --data-dir .cache/vault-exemplo --web-dist apps/web/dist --log-dir .cache/demo-logs --index-file .cache/demo-index.sqlite --rebuild-index --tutor fake
```

Abra [a demo no navegador](http://127.0.0.1:48157/). O cofre, o índice e os logs ficam na pasta `.cache` dessa cópia. Se a porta já estiver em uso, escolha outra em `--port` e use o mesmo número no endereço.

## Percorrer as telas

1. **Aula.** Abra **Hoje** na lateral e escolha a linha **Replicação com líder** identificada como **Aula 04**. Leia a explicação sobre o atraso da réplica e o exemplo da Loja Aurora.
2. **Exercício.** Em **Nesta aula**, abra **Exercício: Decidir**. Escolha **Confirmar depois de gravar no líder e em pelo menos uma réplica elegível**. Em **Por quê?**, escreva “A réplica elegível já guardou a escrita e consegue preservá-la ao assumir”. Clique em **Acho que sei**, veja a correção e clique em **Concluir aula** para voltar a **Hoje**.
3. **Revisão.** Abra **Revisão: Replicação com líder**. No primeiro cartão, escolha **A réplica promovida pode não ter a escrita confirmada**, clique em **Acho que sei** e em **Próximo cartão**. Nos outros dois, escreva “A réplica ainda não aplicou todas as escritas aceitas pelo líder” e “O cliente espera a réplica lenta e percebe mais latência”. Envie cada resposta com **Acho que sei**. Confira o resumo **Revisão concluída**. As respostas de texto podem aparecer como pendentes enquanto o corretor simulado processa o lote. Clique em **Voltar ao Hoje**.
4. **Orientador.** Abra **Conversa**, escreva “O que é atraso de replicação?” e clique em **Enviar**. A resposta fixa começa com **Modo de teste** e aparece aos poucos, com tabela, destaque e diagramas de exemplo.

Ao terminar, pare o servidor com **Ctrl+C**. Para repetir a sessão do início, rode novamente o gerador e o comando do servidor. O gerador substitui todo o cofre de exemplo, incluindo o progresso e a conversa da demo.
