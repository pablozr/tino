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
    { "weekday": 1, "cue": "Depois do jantar", "time": "19:30", "minutes": 25 },
    { "weekday": 6, "cue": null, "time": null, "minutes": 60 }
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
| `slack` | 0 a 2, sempre menor que o número de dias; 0 na rotina vazia |
| `closedWeek` | A segunda-feira da última semana fechada, ou `null` |

- **Semana.** Começa na segunda-feira, pela data local. As contas usam só a data, sem hora, então o horário de verão não desloca o dia.
- **Arquivo ausente.** Equivale à rotina vazia. Nada é criado até o aluno salvar.
- **Arquivo inválido.** Fica no lugar, sem ser renomeado, e vira um aviso. A gravação é recusada até que ele seja corrigido ou apagado. Os outros arquivos `.json` são guardados com outro nome porque o app consegue refazê-los ou seguir sem eles; a rotina é uma escolha do aluno, editável à mão, como `perfil.md` e `plano.md`.
- **Edição à mão.** A leitura devolve uma `revision`, o resumo SHA-256 do conteúdo. A gravação envia a `revision` que leu, e o `vault` confere o arquivo de novo imediatamente antes de substituí-lo. Se mudou, nada é gravado e a API responde 409.

## Consequências

- O chat não vê nem altera a rotina. Para isso seria preciso outra decisão e uma nova avaliação do orientador.
- Os minutos por dia passam a existir em dois lugares: `dailyMinutes` no plano e `minutes` na rotina. A montagem do dia ainda usa só o plano; a regra de precedência fica para a tarefa que ligar as duas.
- Quem grava precisa ler antes e tratar o 409, lendo de novo.
- Resta um intervalo muito curto entre a última conferência e a troca do arquivo, porque o sistema de arquivos não oferece "substitua se não mudou". Uma edição salva exatamente nele seria perdida.
