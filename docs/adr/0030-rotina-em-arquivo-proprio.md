# 0030 Rotina semanal em arquivo próprio

- **Status:** Proposto
- **Data:** 2027-01-01

## Contexto

A rotina diz em que dias da semana o aluno estuda, por quantos minutos, depois de quê (o gatilho) e a que horas quer ser lembrado. Ela também guarda a folga (quantos desses dias podem faltar sem que a semana deixe de ser cumprida) e a última semana fechada.

O lugar mais óbvio seria `plano.md`, que já tem os minutos por dia. Dois fatos impedem:

- O chat regrava `plano.md` inteiro pela ferramenta `write_plan`, a partir dos campos que o modelo enviou. A rotina sumiria na primeira mudança de plano.
- O esquema do plano é lido pelo modelo. Um campo novo ali muda a entrada do orientador e exige nova avaliação ([ADR 0010](0010-avaliacao-do-orientador.md)), por um dado que o modelo não usa.

## Decisão

A rotina fica em `rotina.json`, na raiz da pasta de dados, lida e gravada só pelo `vault` ([ADR 0004](0004-vault-arquivos-como-fonte-da-verdade.md)):

```json
{
  "version": 1,
  "days": [
    { "weekday": 1, "cue": "Depois do jantar", "time": "19:30", "minutes": 25, "since": "2026-12-01" },
    { "weekday": 6, "cue": null, "time": null, "minutes": 60, "since": "2026-12-15" }
  ],
  "slack": 1,
  "closedWeek": "2026-12-28"
}
```

| Campo | Regra |
| --- | --- |
| `days[].weekday` | 0 (domingo) a 6 (sábado), sem repetir |
| `days[].cue` | Texto de 1 a 80 caracteres, ou `null` |
| `days[].time` | `HH:MM` na hora local, ou `null` para não lembrar nesse dia |
| `days[].minutes` | Inteiro de 10 a 90 |
| `days[].since` | Opcional. A data local desde quando o dia vale, `AAAA-MM-DD`. Quem grava é o servidor |
| `slack` | 0 a 2, sempre menor que o número de dias; 0 na rotina vazia |
| `closedWeek` | A segunda-feira da última semana fechada, ou `null` |

- **Semana.** Começa na segunda-feira, pela data local. As contas usam só a data, sem hora, então o horário de verão não desloca o dia.
- **Arquivo ausente.** Equivale à rotina vazia. Nada é criado até o aluno salvar.
- **Arquivo inválido.** Fica no lugar, sem ser renomeado, e vira um aviso. A gravação é recusada até que ele seja corrigido ou apagado. Os outros arquivos `.json` são guardados com outro nome porque o app consegue refazê-los ou seguir sem eles; a rotina é uma escolha do aluno, editável à mão, como `perfil.md` e `plano.md`.
- **Edição à mão.** A leitura devolve uma `revision`, o resumo SHA-256 do conteúdo. A gravação envia a `revision` que leu, e o `vault` confere o arquivo de novo imediatamente antes de substituí-lo. Se mudou, nada é gravado e a API responde 409.
- **Desde quando o dia vale.** Ao gravar, o servidor mantém o `since` dos dias que continuam e põe a data de hoje nos novos e nos que não tinham. Assim, a semana em que a rotina nasceu só conta os dias a partir da criação. Arquivos antigos, sem o campo, continuam válidos: enquanto faltar a data de algum dia, o resumo não fala em dias combinados nem propõe tirar um dia.
- **Fechamento da semana.** `GET /api/today` devolve `weekClosing` enquanto a semana passada não foi fechada. Só ela entra: semanas anteriores não se acumulam. A resposta do aluno (manter, tirar um dia ou editar os dias) vai para `POST /api/routine/close-week` com a `revision` lida e grava, de uma vez, a mudança e o `closedWeek`.
- **Proposta de tirar um dia.** Um dia por vez, e só se ele já valia nas duas últimas semanas e não teve estudo em nenhuma. Não há proposta se for o único dia da rotina nem se as duas semanas passaram inteiras sem estudo, porque isso é uma pausa do aluno, não um dia que não serve.

## Consequências

- O chat não vê nem altera a rotina. Para isso seria preciso outra decisão e uma nova avaliação do orientador.
- Os minutos por dia passam a existir em dois lugares: `dailyMinutes` no plano e `minutes` na rotina. A regra de precedência está no [ADR 0031](0031-dia-de-estudo-segue-a-rotina.md).
- Quem grava precisa ler antes e tratar o 409, lendo de novo.
- Resta um intervalo muito curto entre a última conferência e a troca do arquivo, porque o sistema de arquivos não oferece "substitua se não mudou". Uma edição salva exatamente nele seria perdida.
