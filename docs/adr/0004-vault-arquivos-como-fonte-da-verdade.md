# 0004 — Arquivos como fonte da verdade, acessados só pelo `vault`

- **Status:** Aceito (o item "não há banco de dados" foi revisto pelo [0012](0012-indice-sqlite-derivado.md))
- **Data:** 2026-11-30
- **Decidido por:** Pablo aprovou a proposta; o nome `vault` foi pedido por ele em troca de `store`

## Contexto

Pablo quer aulas e cursos em `.md`, no modelo dos cursos da Anthropic. O agente precisa criar e editar o mesmo conteúdo que a interface mostra. O app é de uma pessoa, numa máquina, com volume pequeno de dados.

## Decisão

- Tudo que o app mostra vem de uma pasta de dados com `.md` e `.json`. Não há banco de dados na primeira versão.
- Só o pacote `vault` lê, escreve e observa essa pasta. Agente, servidor e interface chegam aos dados pela porta do `vault`.
- Toda leitura e escrita é validada pelos esquemas do `core`.
- Escrita atômica: grava em arquivo temporário e renomeia.
- O disco é gravado antes de a interface atualizar.
- Qualquer índice (busca, listas) é cache descartável: apagar e reconstruir a partir dos arquivos tem de funcionar. Em divergência, os arquivos ganham.
- O observador de arquivos agrupa eventos em rajada, para cobrir edições feitas pelo agente ou por um editor externo.

## Consequências

- Os dados são legíveis e editáveis fora do app, versionáveis com git, e sobrevivem ao app.
- O agente escreve no formato certo, porque só escreve pelas ferramentas que passam pelo `vault`.
- Custo: consultas são varredura de arquivos, sem transações entre arquivos. Aceitável no volume esperado; se ficar lento, entra um índice reconstruível, sem mudar a fonte da verdade.
- Edição externa com formato inválido precisa aparecer como erro claro, não sumir em silêncio.
- Antes de gravar por cima de uma aula, um curso, o perfil ou o plano que não dá para ler, o `vault` guarda uma cópia `<nome>.invalid-<data>.md` ao lado. O aviso vem do disco e vale enquanto a cópia estiver lá.
- Arquivar nunca substitui uma sessão já arquivada (o relógio pode voltar): a nova vai para `sessoes/<data>-2.json`, fora da leitura do histórico.
