---
title: A leitura que chega antes da escrita
summary: por que esperar um tempo fixo não corrige uma réplica atrasada
objective: Julgar se a correção de uma IA garante a leitura certa ou só passou no teste.
minutes: 15
concepts:
  - leitura-da-propria-escrita
prerequisites:
  - 04-replicacao
steps:
  - id: espera-fixa
    title: O que o teste provou
    prediction:
      question: No dia de maior movimento, a réplica fica 3 segundos atrasada. O que o cliente vê com a espera de 200 ms?
      options:
        - text: O endereço antigo
          correct: true
        - text: O endereço novo, depois de uma espera maior
          correct: false
        - text: Um erro ao salvar
          correct: false
    check:
      question: A IA troca 200 ms por 2 segundos, e os 50 testes passam de novo. O que dá para afirmar?
      options:
        - text: A página acerta enquanto o atraso ficar abaixo de 2 segundos
          correct: true
        - text: O defeito acabou, porque a espera ficou dez vezes maior
          correct: false
          repair: Uma espera maior torna o erro mais raro, mas não o elimina. Com 3 segundos de atraso, a página volta a mostrar o endereço antigo.
        - text: A réplica nunca atrasa mais de 2 segundos
          correct: false
          repair: O teste só viu o atraso daquele momento. Ele não limita o que acontece com mais carga ou com a rede lenta.
      why: A espera só funciona quando é maior que o atraso, e nada no código mantém o atraso abaixo de 2 segundos.
    secondCase:
      question: Um relatório lê, às 3h, os dados que outra tarefa começa a gravar às 2h. Deu certo por 90 noites. Do que ele depende?
      options:
        - text: De a gravação terminar em menos de uma hora
          correct: true
        - text: De nada, porque 90 noites provam que é seguro
          correct: false
          repair: As 90 noites mostram que a gravação coube em uma hora até agora. Se o volume crescer, ela pode passar das 3h.
        - text: De os dois relógios marcarem a mesma hora
          correct: false
          repair: Mesmo com relógios iguais, o relatório lê dados incompletos se a gravação ainda estiver em andamento.
      why: O horário faz o papel da espera fixa. Ninguém avisa ao relatório que a gravação terminou; ele só supõe.
  - id: condicao
    title: Trocar a espera por uma condição
    check:
      question: Qual destas mudanças garante que o cliente veja o próprio endereço logo depois de salvar?
      options:
        - text: Ler do líder quando o cliente abre o próprio perfil
          correct: true
        - text: Repetir a leitura na réplica até três vezes
          correct: false
          repair: As três leituras podem cair dentro do mesmo atraso. Repetir só ajuda se houver como reconhecer que a resposta está velha.
        - text: Usar uma réplica em uma máquina mais rápida
          correct: false
          repair: A máquina mais rápida tende a reduzir o atraso, mas não o leva a zero nem avisa quando ele cresce.
      why: O líder já gravou o endereço quando confirmou a escrita. Ler dele não depende de quanto a réplica demora.
    secondCase:
      question: A escrita do cliente ficou na posição 812 do log, e a réplica aplicou até a 809. O que ela deve fazer com a leitura?
      options:
        - text: Esperar chegar à 812 ou passar a leitura ao líder
          correct: true
        - text: Responder, porque três operações é pouco
          correct: false
          repair: Uma das três operações que faltam é justamente o endereço novo. A distância pequena não diz o que ficou de fora.
        - text: Pedir que o cliente salve de novo
          correct: false
          repair: A escrita já foi aceita. Salvar de novo cria mais uma operação, e a réplica continua sem a 812.
      why: A posição transforma "já deve ter chegado" em uma pergunta com resposta. Só a partir da 812 a réplica tem o endereço.
exercise:
  kind: revisar
  prompt: Você aprova esta correção ou a devolve? Escreva a resposta para a IA e explique o motivo.
  context: |-
    A IA escreveu:

    > Corrigi o estoque que aparecia desatualizado para o vendedor. Depois de salvar, o painel espera 500 ms e lê da réplica. Testei 100 vezes e não falhou nenhuma.
  rubric:
    criteria:
      - Devolve a correção em vez de aprovar.
      - Explica que a réplica pode atrasar mais do que a espera fixa.
      - Propõe uma condição verificável, como ler do líder ou conferir a posição do log.
check:
  question: Por que um teste que passou 100 vezes não prova que a espera fixa funciona?
  answer: Porque ele só mostra que o atraso ficou menor que a espera durante os testes. Nada impede que o atraso seja maior depois.
---
## Explicação

Na Loja Aurora, um serviço fictício, o cliente salva o endereço novo no líder. A página seguinte lê de uma réplica e, às vezes, mostra o endereço antigo.

Você pediu a uma IA que corrigisse. Ela respondeu: "Agora a página espera 200 ms antes de ler. Testei 50 vezes e funcionou em todas."

Antes de aprovar, falta saber o que esse teste provou.

## Passo: espera-fixa

O cliente vê o endereço antigo. A página espera 200 ms e lê, sem perguntar à réplica se a escrita já chegou. Se o atraso for de 3 segundos, a leitura acontece cedo demais.

Os 50 testes passaram porque, naquele momento, o atraso era menor que 200 ms. Esse atraso muda com a carga, com a rede e com o trabalho acumulado na réplica.

| Atraso da réplica | Espera da página | O que o cliente vê |
| --- | --- | --- |
| 50 ms | 200 ms | endereço novo |
| 3 s | 200 ms | endereço antigo |

O teste mostrou que a correção funciona quando a réplica está em dia. O defeito aparece justamente quando ela não está.

## Passo: condicao

Uma correção segura troca "espere um pouco" por uma condição que o sistema consegue conferir. Há duas formas comuns:

- **Ler do líder.** Ele já tem a escrita que confirmou. O custo é mais trabalho para o líder, por isso vale reservar esse caminho para quem precisa ver o que acabou de salvar.
- **Conferir a posição.** O líder registra cada escrita em uma posição do log. A página leva essa posição na leitura, e a réplica só responde depois de aplicar até ali.

Nas duas, a réplica pode atrasar 50 ms ou 3 segundos: a resposta continua certa. O que muda é o tempo de espera ou a carga no líder.

## Exemplo

A Loja Aurora devolveu a correção com um pedido: "A página do próprio perfil deve ler do líder. Mostre um teste em que a réplica para de receber escritas." Nesse teste, a versão dos 200 ms falha sempre, e a que lê do líder passa.

Essa garantia tem limite: se o líder cair, a leitura falha ou espera a troca de líder. E nem toda página precisa dela. Na lista de produtos mais vendidos, alguns segundos de atraso não mudam nada, e ler da réplica alivia o líder.
