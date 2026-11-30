# 0006 — Corretor isolado do chat

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo aprovou a proposta. O desenho não foi validado por pesquisa nem por uso.

## Contexto

Pablo quer um orientador "não enviesado" e "realista" sobre os avanços dele. Tutores LLM cedem à pressão do aluno numa parcela relevante das vezes, e o mesmo agente que conversa com simpatia tende a dar nota generosa. Pedir honestidade no prompt não basta.

## Decisão

- O corretor é uma entrada própria dentro de `agent`, atrás da porta `GraderPort`, separada do orientador.
- Ele recebe só o exercício, a régua e a resposta. Nunca o histórico do chat nem o perfil emocional da conversa.
- A régua é fixada na criação do exercício, antes de existir resposta, e fica oculta na interface até o envio.
- Toda nota traz evidência: o trecho da resposta que sustenta cada critério.
- Contestar a nota é uma ação própria, com nova correção registrada; conversar com o orientador não muda nota.
- Pablo nunca se dá nota.
- Exercícios de resposta fechada são conferidos pelo `core`, sem agente.

## Consequências

- A regra de honestidade é garantida pela estrutura: o corretor não tem como ser influenciado pelo que não recebe.
- Custo: o corretor não conhece o contexto da conversa, então exercício e régua precisam se bastar. Uma régua ruim produz nota ruim com aparência de rigor.
- Cada correção aberta é uma chamada a mais ao plano; por isso usa o modelo mais barato que der conta.

## Como saber se funcionou

Na Fase 4 (Honestidade): comparar notas do corretor com uma amostra revisada por Pablo, e medir quantas contestações mudam a nota.
