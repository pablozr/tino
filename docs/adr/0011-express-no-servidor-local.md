# 0011 — Express 5 na borda HTTP do servidor local

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo pediu um framework de mercado no lugar do Node HTTP puro

## Contexto

O servidor local (0002) precisa de rotas JSON, stream NDJSON para o chat, SSE para avisos do vault, checagem de Host e Origin, validação de entrada e tratamento de erro. O plano inicial escrevia roteador, leitor de JSON e servidor estático à mão. O projeto é vitrine de currículo, e Express é o framework HTTP mais conhecido do ecossistema Node.

## Decisão

- `express` 5.3.x e `@types/express` 5.0.x em `packages/server`, só nos arquivos `http/*` e `routes/*`.
- Casos de uso não conhecem Express: recebem dados e devolvem dados; o chat recebe `send` e um `AbortSignal`.
- Ordem fixa: guarda de Host/Origin, exigência de `application/json` em POST, `express.json` com 64 KB, rotas, 404 JSON, estáticos, tratador de erro central que responde `ApiErrorBody` sem stack.
- Validação de entrada pelos esquemas zod do `core`, sem biblioteca extra, e um único estilo de erro (`HttpError` e o tratador central).
- Protocolo inalterado (0009): porta fixa, NDJSON e SSE.

## Consequências

- Menos código próprio de infraestrutura; padrões conhecidos por quem lê o repositório.
- Promessas rejeitadas chegam sozinhas ao tratador de erro (Express 5).
- Custo: 28 dependências diretas a mais no servidor, acompanhadas pelo Dependabot; a 5.3.0 corrigiu CVEs em `qs`, `proxy-addr` e `body-parser`.
- O Express é CommonJS; importado por `import express from "express"` em ESM.

## Alternativa descartada

Fastify (esquema JSON próprio duplicaria o zod), Hono (menos difundido para o objetivo do currículo) e Node HTTP puro (mais código próprio).

## Não verificado

Execução dentro do `utilityProcess` do Electron 45.5: inferida (JS puro sobre `node:http`; o mesmo processo já rodou `.ts` e built-ins do Node); a conferir manualmente na casca.
