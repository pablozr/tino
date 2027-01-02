# 0031 Dia de estudo pela rotina e sem IA ao abrir

- **Status:** Proposto. Substitui, no [0018](0018-fsrs-cartoes-e-avaliacoes.md), o rascunho da sessão pela IA e a correção de pendentes ao abrir o dia, e no [0013](0013-modelo-por-tarefa.md), o uso do modelo da sessão pelo app. Completa o [0030](0030-rotina-em-arquivo-proprio.md)
- **Data:** 2027-01-01

## Contexto

Abrir o app chamava a IA duas vezes: para escrever a sessão do dia e para corrigir as respostas de texto pendentes. Isso gastava a cota da assinatura do aluno sem ele ter pedido nada, e a tela esperava por uma escolha que as regras do `core` já sabem fazer.

A rotina semanal também não mudava nada: o dia era sempre montado com os minutos do plano, todo dia era dia de estudo e o lembrete do desktop tinha uma hora só.

## Decisão

- **Abrir o app não chama a IA.** O servidor monta a sessão com as regras do `core`: as revisões vencidas e, depois, as aulas pendentes do curso atual, em ordem, enquanto couberem nos minutos do dia. A primeira aula entra mesmo sem caber. A sessão já gravada no dia continua valendo.
- **Pendentes esperam uma ação do aluno.** As respostas de texto pendentes de cartão são corrigidas quando a revisão termina ou o aluno sai dela depois de responder, ou quando o aluno escolhe **Corrigir agora**, no resumo da revisão e em Agora (`POST /api/reviews/grade`). As de exercício, quando o aluno reenvia.
- **Minutos do dia.** Se a rotina tem dias, valem os minutos do dia de hoje. Sem rotina, ou com `rotina.json` inválido, vale `dailyMinutes` do plano.
- **Dia livre.** É o dia que não está numa rotina com dias. `GET /api/today` informa `studyDay.free` e o próximo dia de estudo. O próximo passo continua disponível, e nada é marcado como atrasado.
- **Pouco tempo.** `GET /api/today?minutes=10` acrescenta `shortStep`: os cartões que cabem nesse tempo ou, sem cartões, a aula. A consulta não grava nada.
- **Lembrete.** Continua desligado até o aluno ligar. Com rotina, avisa uma vez, a partir da hora daquele dia, se ainda não houve estudo. Dia livre ou sem hora não avisa. Sem rotina, valem a hora das Configurações e a regra anterior. A rotina é relida a cada minuto, e as contas usam a hora local do computador.

## Consequências

- Abrir o app não gasta cota e funciona igual sem internet.
- A sessão perde o motivo escrito pela IA e a escolha de voltar a uma aula de base frágil. A revisão por conceito do [0020](0020-dominio-revisao-e-padroes-de-erro.md) ainda traz os cartões dessa base.
- Um cartão cuja correção falhou fica fora da revisão até ter nota. Agora mostra quantos estão assim, para o aluno pedir a correção.
- Mudar a rotina não refaz a sessão já gravada hoje. Os minutos e o dia livre informados pela API mudam na hora.
- `generateSession` e seus evals continuam no código, sem uso pelo app. Removê-los muda a impressão digital dos evals e pede outra decisão.
