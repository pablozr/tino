# 0032 Rumo pesquisado com consentimento

- **Status:** Proposto. Completa o [0017](0017-papel-research-e-descoberta.md), que criou o papel `research`, e usa a rotina do [0030](0030-rotina-em-arquivo-proprio.md)
- **Data:** 2027-01-01

## Contexto

O Tino ensina bem o que o aluno já escolheu, mas não ajudava quem não sabe o que estudar. A descoberta de tópicos devolve uma lista de temas, sem dizer qual vale agora nem por quê. Uma resposta do modelo sem pesquisa seria pior: parece atual e não dá para conferir.

Pesquisar carreira também manda para fora do computador um texto sobre a pessoa. E o menu já tinha uma tela pouco usada, **Guardados**, que repetia as aulas do Estudo.

## Decisão

- **Só o resumo confirmado sai.** A pesquisa recebe seis campos que o aluno lê e edita: o que faz, o que quer mudar, o que pesa, minutos por semana, região e texto colado. O servidor não junta perfil, progresso nem conversa. O schema recusa e-mail. Nome de pessoa e de empresa não dá para reconhecer com segurança por código, então a tela pede a conferência.
- **Nada começa sozinho.** A pesquisa e a revisão só rodam com clique, uma por vez, e podem ser canceladas. Não há nova tentativa automática nem aviso de novidade.
- **Mesmo caminho de execução.** `researchDirection` usa o papel `research`, a consulta estruturada e a checagem de URL lida que já existiam. Só tem `WebSearch` e `WebFetch`.
- **O código recusa o que não tem lastro.** São 2 ou 3 direções, uma só `now`, cada uma com contra-argumento, teste de 7 a 14 dias e pelo menos 2 fontes `https` distintas, abertas com `WebFetch` naquela execução, em site público. A data ausente fica `null` e aparece como "data não informada". Sites que exigem login não valem como fonte: o texto colado é só pista.
- **A força é contada, não opinada.** Cada fonte declara um sinal: uso, procura ou permanência. O `core` conta os tipos de sinal que vêm de origens diferentes e daí sai a força. Sem nenhum sinal, a direção não pode ser `now` nem ser escolhida.
- **Um arquivo por pesquisa.** `rumos/AAAA-MM-DD-<slug>.json`, versionado, gravado só com o resultado inteiro. Arquivo inválido vira aviso e fica intacto. Vale o rumo da escolha mais recente, não o da última pesquisa.
- **Escolher é retomável.** O id do curso sai da direção e da hora da pesquisa, então dois rumos do mesmo dia não dividem o curso. Repetir a escolha acha o curso em vez de criar outro e continua da etapa que faltou: curso, foco e aula 1. A rotina é só proposta; grava quando o aluno confirma.
- **Rever recebe o rumo anterior** e pode concluir que nada muda o plano. A tela mostra antes o que vai dele, e o servidor recusa se o arquivo mudou depois disso.
- **Rumo ocupa o lugar de Guardados.** Os guardados ficam em **Para decidir**, com as mesmas ações. As colunas de aulas saem da tela. `#/quadro` abre Rumo.

## Consequências

- O aluno consegue conferir cada afirmação na fonte. A checagem prova que a página foi aberta, não que ela sustenta a frase: isso fica para os evals e para o próprio aluno.
- O sinal, a origem e se a fonte é fato ou opinião são declarados pelo modelo. Um erro dele muda a força calculada.
- Criar o curso depois da escolha é a autoria de sempre, e ela envia o perfil ao Claude. O limite do resumo vale para a pesquisa.
- A pesquisa usa só o Claude, mesmo com o piloto do Codex ligado, e gasta a cota da assinatura. Ainda não há medida de tempo nem de custo.
- Há um prompt novo e a impressão digital dos evals muda. Os casos novos só têm a checagem grátis até uma avaliação paga ser autorizada.
