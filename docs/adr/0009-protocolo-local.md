# 0009 — Protocolo entre o app e o servidor local

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo, ao fechar a borda HTTP do servidor (0002, 0011)

## Contexto

A tela (Electron ou navegador em desenvolvimento) fala com o servidor local (0002). Ele escuta só nesta máquina, mas qualquer página aberta no navegador também alcança `127.0.0.1`, então o protocolo precisa de defesa própria. O chat entrega o texto aos poucos, e o vault muda por fora do app (o usuário edita um arquivo).

## Decisão

- Porta fixa 47821 em `127.0.0.1`, nunca em `0.0.0.0`; muda por `--port` ou `TINO_PORT`.
- JSON sobre HTTP para leituras e ações. POST exige `application/json` (415 caso contrário) e corpo de até 64 KB.
- O chat (`POST /api/chat`) responde NDJSON: um evento por linha, sempre terminado por `done` ou `error`. Fechar a conexão cancela o turno.
- GETs não têm efeito colateral; preparar o dia é `POST /api/today/ensure`, chamado pelo web ao abrir e ao voltar a ficar visível, e pelo servidor ao iniciar.
- Avisos de mudança do vault por SSE (`GET /api/events`): `hello` ao conectar, `change` com os assuntos alterados, `: ping` a cada 25 s.
- Toda requisição passa pela guarda: `Host` precisa ser `127.0.0.1:<porta>` ou `localhost:<porta>`, e `Origin`, quando presente, precisa estar na lista (`app://tino`, o próprio servidor, e as origens do Vite só com `--dev-origins`, usado por `npm run dev`/`dev:fake`). Fora disso, 403.
- Erros têm um formato só, `{ error: { code, message, issues? } }`, sem stack. Entrada e resposta são validadas pelos esquemas zod do `core`.
- Sem WebSocket e sem autenticação por token: o canal é local e as duas guardas acima cobrem o ataque que existe, uma página externa falando com a porta local.

## Consequências

- Qualquer cliente HTTP comum depura o servidor; o smoke usa só `node:http`.
- Porta fixa pode estar ocupada: o servidor sai com código 3 e a casca mostra "porta ocupada".
- SSE e NDJSON passam por qualquer proxy de desenvolvimento sem configuração.
- Um processo local malicioso do mesmo usuário alcança a porta (envia `Host` correto e sem `Origin`); o protocolo não o impede, só a conta do sistema.

## Alternativas descartadas

WebSocket (duas vias que o chat não usa, mais estado de conexão), porta aleatória com token (a tela de desenvolvimento no navegador precisaria descobri-la) e IPC do Electron (prenderia o servidor à casca, contra o 0002).
