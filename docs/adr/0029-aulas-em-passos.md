# 0029 — Aulas em passos, com profundidade cobrada no rascunho

- **Status:** Proposto
- **Data:** 2027-01-01

## Contexto

As aulas saíam corretas e rasas. O prompt do autor pedia texto curto, a aula juntava vários conceitos, e a rubrica dos evals aprovava uma aula bem escrita que só definia e recomendava. O aluno lia tudo de uma vez e só era conferido no fim.

## Decisão

- **Passos no arquivo da aula.** A aula ganha `steps`, de 1 a 3. Cada passo tem um palpite opcional que nunca vale nota, o texto, uma checagem e um segundo caso. Toda opção errada traz o conserto daquele erro.
- **Perguntas no frontmatter, texto no corpo.** As perguntas são dados com campos obrigatórios e cabem no YAML. O texto é Markdown e fica em `## Passo: <id>`, legível e editável à mão.
- **Explicação e exemplo continuam obrigatórios.** Com passos, viram a abertura e o fechamento. Assim a busca, a tela e o corretor leem os mesmos campos nas aulas novas e nas antigas.
- **Opcional ao ler, exigido ao escrever.** `steps`, `sources` e a `variant` do cartão são opcionais no `core`. O esquema do rascunho do autor exige `steps` e `variant`. Nenhuma aula antiga precisa de migração.
- **Uma ideia por aula, no máximo 2 conceitos.** Profundidade é mecanismo, caso completo, limite e alternativa com a troca. Não é tamanho. O que não couber vira outra aula, e o autor avisa o orientador.
- **Opções justas.** O rascunho é devolvido para reparo quando a certa passa de 1,4 vez a maior errada e tem mais de 15 caracteres a mais, e isso acontece em mais de um quarto das perguntas. Um caso isolado não justifica reescrever a aula inteira. A posição não é cobrada: a tela embaralha as opções dos passos e dos cartões.
- **Reparo por campo.** Quando o rascunho é recusado por campos identificados, uma chamada curta à parte pede só esses campos, e a aula montada passa pela mesma validação. Se não servir, vale o reenvio da aula inteira.
- **Fontes atrás de uma opção.** Com `authorSources` ligado em `createClaudeTutor`, o autor lê de 2 a 4 páginas primárias e as cita com data ou versão. Fonte ou link que não foi aberto sai da aula. Se a escrita com fontes falha ou passa do prazo, o autor escreve sem elas. Desligado por padrão: em 4 pares de aulas, as fontes evitaram um erro grave numa regra de imposto que tinha acabado de mudar, mas a aula custou 2,6 vezes mais e demorou cerca de 3 minutos a mais na mediana, acima do limite fixado antes da medição. É 1 par por assunto: indica direção, não prova.
- **A régua cobra conteúdo.** A rubrica didática exige mecanismo, caso completo, limite, alternativa e checagem em caso novo. Tamanho não pontua, por isso o critério de caber nos minutos saiu. A calibração usa pares raso e forte de tamanho parecido.

## Consequências

- O rascunho fica maior, e escrever uma aula demora mais. Nas medições, o primeiro rascunho levou de 3 a 5 minutos, contra 1 no formato antigo. O prazo da primeira escrita passa a 12 minutos, o de cada correção, a 6, e o do turno do chat, a 25. Com fontes, a tentativa inteira tem 11 minutos, e a escrita sem fontes que a substitui, 10.
- Prompts e casos mudam a impressão digital dos evals. O `check:evals` acusa drift até uma rodada ao vivo aprovada regravar a baseline.
- As notas didáticas antigas não se comparam com as novas.
- Uma versão do Tino anterior a este formato trata a aula em passos como ilegível, porque não conhece as seções `## Passo:`.
- As respostas dos passos vão para a tela junto com a aula, porque não valem nota.
- O que o aluno marca em cada passo fica em `passos.json`, arquivo opcional da pasta de dados: a primeira resposta, a data e as perguntas que ela respondeu. Não é avaliação, por isso não entra em `avaliacoes/`, não vira nota e não agenda revisão. A aula retoma dele em qualquer janela, e o tutor só vê o gabarito de um passo depois da resposta.
- Com fontes ligadas, a aula gasta mais cota e o tema da aula aparece nas buscas. O mapa de privacidade precisa dizer isso antes de a opção virar padrão.
