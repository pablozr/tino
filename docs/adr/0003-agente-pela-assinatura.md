# 0003 — Agente via Agent SDK autenticado pela assinatura

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo (requisito desde o primeiro pedido)

## Contexto

Pablo quer que o orientador use a assinatura Claude dele, sem cobrança por API. O Claude Agent SDK, quando a máquina está logada no Claude Code, consome os limites do plano; esse uso é individual. Uma `ANTHROPIC_API_KEY` no ambiente tem precedência sobre o login e cobraria da API. Os limites do plano são compartilhados com o uso normal de Claude Code de Pablo.

O protótipo confirmou: `apiKeySource=none`, resposta em streaming, e com uma chave falsa no ambiente o agente continuou respondendo pela assinatura depois da limpeza.

## Decisão

- O agente roda localmente pelo Claude Agent SDK (TypeScript), usando o login do Claude Code.
- Antes de iniciar o SDK, o app remove do ambiente dele todas as variáveis `ANTHROPIC_*` e `CLAUDE_CODE_*`, e avisa na interface se havia chave ou token definidos.
- O agente não carrega configurações do usuário nem do projeto (`settingSources: []`) e só recebe as ferramentas do próprio app.
- Execuções automáticas têm teto: uma geração de sessão por dia e um relatório por semana. O que não precisa do agente não o chama (ver 0005).

## Consequências

- Sem custo de API e sem chave para guardar.
- O app é de uso individual, nesta máquina, e depende de o Claude Code estar logado.
- Limite do plano esgotado deixa o agente indisponível; por isso existem a sessão de reserva e as regras que rodam sem agente.
- Cada chamada ao SDK inicia um subprocesso (1 a 3 s e cerca de 210 MB enquanto responde).

## Não verificado

O consumo aparecendo em claude.ai > Configurações > Uso, e não no Console da API. É conferência manual de Pablo.
