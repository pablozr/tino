# 0007 — Arquivos puros, agrupados por assunto

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo pediu os arquivos puros e aprovou o agrupamento por assunto

## Contexto

Pablo pediu arquivos puros, sem contratos misturados com implementação: "algo bem clean e desacoplado". A primeira forma proposta foi separar por tipo (`core/types/`, `core/ports/`). A pesquisa sobre organização de código mostrou o custo disso: uma funcionalidade fica espalhada por várias pastas e cada mudança toca todas.

## Decisão

**Arquivos puros:**

- Um arquivo, um papel: contrato, implementação ou montagem. Nunca dois.
- Contratos moram só no `core`. Implementação não declara tipo exportado.
- `index.ts` só reexporta, sem lógica.
- Na interface: componente só desenha, busca de dados fica em hooks, estilo em arquivo próprio.

**Agrupar por assunto:**

- Dentro de `core` e de `web`, as pastas são os assuntos do domínio: `lesson/`, `review/`, `session/`, `grading/`.
- O papel do arquivo aparece no sufixo: `lesson.types.ts`, `lesson.rules.ts`, `lesson.schema.ts`.
- As portas ficam juntas em `core/ports/`, porque são o contrato entre pacotes e não pertencem a um assunto só.

## Consequências

- Dá para saber o que um arquivo faz pelo nome, e uma funcionalidade nova ou removida mexe em uma pasta.
- Custo: mais arquivos pequenos, e código realmente comum a vários assuntos precisa de um lugar próprio (`shared/`), usado com parcimônia.

## Alternativa descartada

Separar por tipo de arquivo (`core/types/` com todos os tipos juntos): espalha cada funcionalidade por várias pastas.
