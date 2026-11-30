# 0005 — Monorepo em camadas com portas no `core`

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo aprovou a proposta, pedindo algo "bem clean e desacoplado"

## Contexto

O projeto tem partes com motivos diferentes para mudar: a casca (já trocada uma vez), o armazenamento, o agente e a interface. A crítica mais comum a portas e adaptadores é o excesso de estrutura em projeto pequeno, então a separação precisa ser a mínima que se paga.

## Decisão

Monorepo com npm workspaces, TypeScript em tudo:

```
apps/desktop   casca
apps/web       interface React
packages/core    domínio puro e contratos
packages/vault   pasta de dados
packages/agent   orientador e corretor
packages/server  servidor local
```

| Camada | Depende de |
|---|---|
| `core` | nada |
| `vault` | `core` |
| `agent` | `core` |
| `server` | `core`, `vault`, `agent` |
| `web` | `core` (só tipos e contrato) |
| `desktop` | nada do domínio |

- Dependência só para baixo. `core` não tem disco, rede nem agente.
- As portas (`VaultPort`, `TutorPort`, `GraderPort`) são declaradas no `core`. `vault` e `agent` as implementam. `agent` recebe a porta do `vault` pronta, sem importar o pacote.
- O `server` é o único lugar que conhece as implementações concretas e liga uma na outra.
- Porta só onde há segunda implementação real ou falsa de teste. Nada de porta para tudo.
- O que não precisa do agente fica no `core`: conferir cartão de seleção, calcular próxima revisão, montar sessão de reserva.
- As fronteiras são conferidas por máquina: cada pacote declara no `package.json` só o que pode importar, e uma checagem do grafo de imports roda junto com os testes.
- Testes automatizados em `core` e `vault`.
- O design system fica dentro de `web`; vira pacote só se houver segunda interface.

## Consequências

- Trocar armazenamento, agente ou casca mexe em um pacote.
- `core` e `agent` são testáveis com porta falsa, sem disco e sem gastar o plano.
- Custo: seis pacotes para um projeto de uma pessoa, e disciplina para não criar portas e pacotes além destes.

## Deixado para quem construir

A ferramenta de checagem do grafo (dependency-cruiser ou eslint-plugin-boundaries).
