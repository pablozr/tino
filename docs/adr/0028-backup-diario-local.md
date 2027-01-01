# 0028 Cópia diária local da pasta dos estudos

- **Status:** Proposto
- **Data:** 2027-01-01

## Contexto

A pasta dos estudos é a única fonte da verdade ([ADR 0004](0004-vault-arquivos-como-fonte-da-verdade.md)). Um arquivo apagado, estragado ou editado por engano não tinha volta pelo app.

## Decisão

- Uma cópia por dia, feita pelo servidor na fila das gravações, em pastas comuns (sem compactação nem dependência nova) em `backups/<hash da pasta>`, ao lado das preferências do computador. O índice não entra: é derivado.
- Ficam 7 diárias e 4 semanais. Com a pasta encolhida para menos da metade, a rotação só descarta cópias também pequenas.
- Restaurar guarda antes o estado atual e **não apaga** arquivos que a cópia não tem.

## Consequências

- Não protege contra perda do disco.
- Apagar algo dos estudos não apaga das cópias existentes.
- Restaurar não desfaz criações: um arquivo novo que atrapalhe precisa ser removido à mão.
- Um arquivo travado faz a cópia do dia falhar inteira; nova tentativa ao reabrir o app ou na virada do dia.
- Uma conversa em andamento e o plano gravado por ferramenta do agente não passam pela fila, então podem ser escritos durante a cópia ou a restauração.
