# Langfuse para calibração fictícia

Use um projeto dedicado na região europeia do Langfuse Cloud, com dados fictícios. Defina no ambiente `LANGFUSE_SYNTHETIC_PROJECT_ID` com o ID do projeto e as duas chaves de projeto, `LANGFUSE_PUBLIC_KEY` e `LANGFUSE_SECRET_KEY`. O ID é uma declaração do operador. O Tino confere a associação das chaves e mantém a exportação desligada sem essa configuração ou em CI.

O Tino registra a região, o projeto, o ID remoto aleatório e a data de início em `%LOCALAPPDATA%\Tino\telemetry\langfuse.sqlite`, fora do cofre e dos logs de execução. Grava o ID antes da tentativa de envio. Preserve o arquivo para que a poda alcance também os traces com entrega incerta. As chaves podem mudar sem perder as entradas do mesmo projeto.

## Poda

1. Rode `npm run langfuse:prune -w @tino/agent` para ver o corte UTC, a quantidade pendente e o registro pendente mais antigo. A prévia lê o SQLite local e funciona sem consulta ao serviço.
2. Confira o projeto e o corte. Para executar, rode `npm run langfuse:prune -w @tino/agent -- --apply --before <corte-UTC-da-previa>`. O corte deve ter pelo menos 30 dias, e só datas estritamente anteriores a ele entram. Rode uma poda por vez.
3. O comando verifica o projeto remoto antes de pedir a exclusão, envia até mil IDs por lote e para se o serviço recusar um lote. Os pedidos aceitos ficam registrados e os pendentes aparecem na próxima prévia. Em caso de limite de uso, aguarde a janela do serviço antes de repetir.

O plano Hobby tem janela de leitura de 30 dias. Uma consulta remota vazia depois desse prazo, por si só, não confirma exclusão. O Langfuse processa os pedidos em segundo plano e a poda manual pode ultrapassar 30 dias pelo intervalo entre execuções. Traces anteriores a este registro precisam de tratamento separado. [Exclusão de traces](https://langfuse.com/docs/administration/data-deletion#trace-deletion-limitations) · [Janela de consulta](https://langfuse.com/faq/all/data-access-vs-data-retention) · [Limites da API](https://langfuse.com/faq/all/api-limits)
