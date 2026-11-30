# Study

Orientador de estudos pessoal para Windows: abre pela bandeja, monta a sessão do dia (revisão curta e aula) e conversa com um orientador que usa a assinatura do Claude Code. Os cursos, as aulas e o progresso ficam em arquivos `.md` e `.json` numa pasta de dados.

## Requisitos
- Windows 11
- Node 24 (`>=24.12`)
- Claude Code instalado e logado

## Começando
```
npm install
npm run verify
```
`npm run verify` roda typecheck, checagem de camadas, testes e build.

## Aviso
Não versione a pasta de dados (`dados/` no desenvolvimento, `Documents/Study` no uso normal): ela guarda o seu estudo.
