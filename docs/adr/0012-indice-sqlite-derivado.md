# 0012 — Índice SQLite derivado e reconstruível

- **Status:** Aceito (o grafo de conceitos foi revisto pelo [0019](0019-grafo-de-conceitos-no-plano.md))
- **Data:** 2026-11-30
- **Decidido por:** Pablo pediu SQLite já na Fase 1, como índice; os arquivos continuam fonte da verdade

## Contexto

O agente precisa achar aulas sem varrer a pasta, as telas precisam de estatística de sessões, e o roteiro prevê um grafo de conceitos. O 0004 já previa um índice descartável; este ADR revê só o item "não há banco de dados na primeira versão".

## Decisão

- `node:sqlite` embutido (release candidate desde o Node 24.15), sem dependência nativa. Verificado no Node 24.19, no Node 24.22.3 do Electron 45.5 dentro do `utilityProcess` e no vitest 5, com FTS5 e `remove_diacritics`.
- Pacote `packages/index`, que importa só o `core`; a porta `IndexPort` fica no `core`. O índice lê pela `VaultPort` (`manifest()` com sha256 mais os leitores); só o `vault` toca na pasta.
- Arquivo fora do vault: `%LOCALAPPDATA%\Tino\index\vault-<hash do caminho>.sqlite` (configurável).
- Atualização: o observador do vault marca sujo; cada consulta reconcilia se sujo ou com mais de 60 s; compara hashes e aplica numa transação.
- Sem migrações: `SCHEMA_VERSION` diferente, arquivo corrompido ou outro vault fazem o banco ser apagado e reconstruído.
- Modo degradado: sem banco, o histórico vem direto do vault e a busca avisa o agente.
- Agora: referências de arquivos com hash, busca de texto completo em aulas e cursos, histórico de sessões, conclusões e pré-requisitos das aulas. O grafo de conceitos (conceitos das aulas e arestas derivadas dos pré-requisitos) volta com o item correspondente do roadmap (`docs/roadmap.md`).

## Consequências

- Apagar o banco não perde nada; um teste prova que a reconstrução dá o mesmo conteúdo.
- O agente busca por `search_vault` e evita aula duplicada.
- Custo: um pacote e um esquema SQL a manter; leituras de hash de todos os arquivos a cada reconciliação (aceitável no volume de uma pessoa).

## Alternativa descartada

`better-sqlite3`: binário nativo não serve ao mesmo tempo ao Node e ao Electron sem rebuild. `sql.js`: só em memória, regrava o arquivo inteiro.

## Em aberto (Fase 2 em diante)

Tentativas, domínio por conceito com esquecimento, repetição espaçada, registro de erros recorrentes e arestas declaradas à mão.
