# 0002 — Servidor local em processo separado da casca

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo aprovou a proposta

## Contexto

A casca já travou o projeto uma vez (ver 0001) e pode mudar de novo. O agente, os casos de uso e o acesso aos arquivos não podem depender dela. No Electron seria possível rodar tudo dentro do processo principal, mas isso amarraria o app à casca e deixaria trabalho pesado no processo que cuida da janela.

## Decisão

O servidor (`packages/server`) é um processo à parte. Ele expõe HTTP local em `127.0.0.1`, com streaming (NDJSON) para o chat, e aceita só as origens conhecidas da interface. A interface (`apps/web`) fala apenas com ele. A casca apenas o inicia e o encerra; no Electron, via `utilityProcess` (Node embutido).

O servidor encerra sozinho quando a casca morre, e a casca mata a árvore do processo se ele não sair em 2 segundos.

## Consequências

- Trocar a casca não toca em servidor nem interface.
- Modo navegador de graça: servidor mais interface rodam sem casca, para desenvolver e como reserva.
- Custo: um processo a mais (cerca de 80 MB medidos) e um ciclo de vida para supervisionar (órfãos, porta ocupada).
- A interface não tem acesso a disco nem ao agente; tudo passa pelo contrato definido no `core`.

## Deixado para quem construir

Porta fixa ou escolhida na subida, e se o canal continua HTTP com NDJSON ou vira WebSocket.
