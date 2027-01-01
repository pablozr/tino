# 0028 Cópia diária local da pasta dos estudos

- **Status:** Proposto
- **Data:** 2027-01-01

## Contexto

A pasta dos estudos é a única fonte da verdade ([ADR 0004](0004-vault-arquivos-como-fonte-da-verdade.md)). Um arquivo apagado, estragado ou editado por engano não tinha volta pelo app.

## Decisão

- Uma cópia por dia, feita pelo servidor na fila das gravações, em pastas comuns (sem compactação nem dependência nova) em `backups/<hash da pasta>`, ao lado das preferências do computador. O índice não entra: é derivado.
- Ficam 7 diárias e 4 semanais. Com a pasta encolhida para menos da metade, a rotação só descarta cópias também pequenas.
- Um salto do relógio não apaga cópias sozinho: as diárias com data no futuro não saem nem ocupam o lugar das atuais. Elas passam a se chamar `AAAA-MM-DD-adiantada-N`, para o dia verdadeiro ter a sua cópia quando chegar. Além disso, a idade das "antes de restaurar" precisa ser confirmada pelas diárias.
- Antes de apagar, a rotação tira a cópia da lista, trocando o nome da pasta: uma cópia em uso fica inteira ou some, nunca pela metade. Falha da rotação vai só para o log.
- Uma cópia só vale depois de conferir que todos os arquivos estão lá com o tamanho esperado e de mandar o conteúdo para o disco (`fsync`). O servidor só copia depois de conseguir a porta: uma segunda instância sai antes de tocar nas cópias.
- Restaurar guarda antes o estado atual e **não apaga** arquivos que a cópia não tem. As cópias "antes de restaurar" dos últimos 7 dias ficam todas; das mais antigas, ficam 5. Uma cópia só conta como antiga se também houver 7 cópias diárias feitas depois dela.
- Antes da primeira troca, a restauração confere se todos os destinos aceitam gravação e grava um marcador (`restauracao.json`) na pasta das cópias. O marcador sai no fim.
  - Um segundo arquivo, vazio (`restauracao-parada`), proíbe a conclusão automática enquanto existe. Ele nasce antes do marcador, sai logo antes da primeira troca e volta se algo falhar. Fica separado porque outro programa pode travar o marcador, mas não um arquivo que ainda não existe.
  - Se o app foi encerrado no meio das trocas, a próxima abertura guarda uma nova cópia do estado atual e conclui a restauração antes de ler ou gravar os estudos. Os pedidos esperam. É uma tentativa só: `restauracao-parada` é criado antes de ela começar. Se ela também for cortada, se não der para criar esse arquivo ou se o marcador não puder ser lido, o app só avisa. Um encerramento antes da primeira troca também só avisa.
  - Se a restauração falhou com o app aberto, ou não deu para concluir, o app abre e avisa, sem tentar sozinho de novo: a pessoa pode ter estudado depois do aviso, e concluir mais tarde cobriria esse estudo. Ela escolhe a cópia e restaura outra vez.
  - Se não der para criar `restauracao-parada`, o marcador é removido: o aviso pode não voltar na próxima abertura, mas nada é coberto. Só resta risco se as duas coisas falharem juntas, por exemplo se a pasta das cópias inteira recusar gravação.
  - O marcador guarda a cópia feita antes da **primeira** tentativa, e as tentativas seguintes a levam adiante: as cópias delas já podem ser a mistura. A lista marca essa cópia. O que foi estudado entre duas tentativas está na "antes de restaurar" mais recente. Se o marcador ficou ilegível, nenhuma é marcada.
  - Um arquivo igual ao da cópia não é gravado, então não impede a restauração mesmo com link físico. Se fosse mudar, a restauração recusa e diz que o motivo é o link.
  - As cópias citadas no marcador ficam fora da rotação.
- Mensagens da conversa e a separação de arquivo quebrado gravam fora da fila do servidor; no pacote do vault, elas, a cópia e a restauração nunca rodam ao mesmo tempo (`exclusive`).

## Consequências

- Desligar espera a cópia ou a restauração em andamento por no máximo 1,5 s; depois o processo encerra assim mesmo. A cópia cortada não vale, e a restauração cortada segue a regra da próxima abertura.
- Com o relógio adiantado por vários dias e depois acertado, as cópias com data no futuro ocupam espaço até essa data chegar e sair das 7 diárias.
- Não protege contra perda do disco.
- Apagar algo dos estudos não apaga das cópias existentes.
- Restaurar não desfaz criações: um arquivo novo que atrapalhe precisa ser removido à mão.
- Um arquivo travado faz a cópia do dia falhar inteira; nova tentativa ao reabrir o app ou na virada do dia.
- A primeira cópia do dia segura as gravações pedidas enquanto ela roda, conversa inclusive: 8,6 s medidos com 2.000 arquivos, antes do `fsync`, que soma algum tempo. A leitura não espera.
- Uma resposta do orientador em andamento durante a restauração pode deixar a pergunta só na cópia "antes de restaurar" e a resposta nos estudos.
- A proteção vale para um servidor. Editores externos e outro processo do Tino sobre a mesma pasta não esperam.
