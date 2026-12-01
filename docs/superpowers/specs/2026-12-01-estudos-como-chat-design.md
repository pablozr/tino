# Estudos como chat

Aprovado por Pablo em 2026-12-01.

## Por quê

Pablo quer que o app comece pela conversa: ele conversa com o orientador e, a partir da conversa, o orientador sugere estudos. Cada estudo aberto vira um chat próprio, com as aulas e o progresso ao lado.

## Abordagens

- **Escolhida:** chat geral como início, mais um chat contínuo por estudo, gravado em arquivo próprio.
- **Descartada:** um arquivo por dia com cada mensagem marcada pelo curso. O armazenamento seria mais simples, mas mistura os assuntos e obriga a filtrar a cada leitura.
- **Descartada:** um chat por aula. É granular demais para um estudo que dura semanas.

## Desenho

- **Estudo = curso.** Projetos entram como estudos só na Fase 3.
- **Barra lateral:**
  - **Conversa** (chat geral) é o primeiro item e a tela inicial do app;
  - **Hoje** e **Quadro** continuam como estão;
  - abaixo, os estudos. Clicar num estudo abre o estudo, não a próxima aula.
- **Tela do estudo** (`#/estudo/<curso>`):
  - chat do estudo no centro;
  - à direita, as aulas (feitas, próxima, planejadas) com link para abrir, e o andamento do curso.
- **"Perguntar sobre esta aula"** abre o chat do estudo com a aula em foco.
- **Aviso de curso criado:** quando o orientador cria um curso no chat geral, o aviso de ação ("criou curso") leva ao estudo novo.
- **Gravação:**
  - o chat geral continua em `conversas/<data>.jsonl`;
  - cada estudo tem um arquivo contínuo, `conversas/cursos/<curso>.jsonl`;
  - nada é migrado.
- **Contexto do orientador num estudo:**
  - título, objetivo e aulas (escritas e planejadas, com o que já foi concluído) do curso;
  - as últimas mensagens daquele estudo.
- **Sessão do orientador:** a sessão viva reabre quando muda o estudo (além do dia e do modo).

## Fora do escopo

- Migrar conversas antigas.
- Várias conversas dentro do mesmo estudo.
- Projetos de código.

## Para quem implementa

- Nomes de componentes, forma exata da API e detalhes visuais ficam com quem implementa, seguindo os mockups em `docs/design/mockups/` e o CLAUDE.md do projeto.
- A mudança de contexto e de prompt altera a impressão digital dos evals. A baseline é regravada ao fim da Fase 2.
