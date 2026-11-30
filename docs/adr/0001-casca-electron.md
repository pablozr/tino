# 0001 — Casca do app em Electron

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo, depois do teste em `spike/electron-shell`

## Contexto

O app precisa estar sempre presente (bandeja, início com o Windows, atalho global), porque o atrito de abrir é o que faz Pablo abandonar a rotina. A primeira escolha foi Tauri 2, por ser leve, e Pablo não gosta do peso do Electron.

O Tauri não compila nesta máquina: o Smart App Control do Windows está ligado e bloqueia executáveis sem assinatura, o que inclui os scripts de build do cargo (erro `os error 4551`) e o `.exe` final. Desligar essa proteção é decisão só de Pablo e não foi feito.

O teste do Electron (45.5.0) mostrou:

- o `electron.exe` oficial roda com o Smart App Control ligado, sem eventos de bloqueio, apesar de não ser assinado (`NotSigned`): passa pela reputação do arquivo;
- o agente responde de dentro da casca pela assinatura (`apiKeySource=none`, `is_error=false`);
- o servidor roda no Node embutido do Electron via `utilityProcess`, direto do `.ts`, sem Node instalado;
- memória da árvore de processos: cerca de 390 MB em uso (190 MB privados) parado na bandeja; cerca de 600 MB durante uma resposta, dos quais uns 210 MB são o subprocesso do Claude Code e existiriam em qualquer casca.

## Decisão

A casca é Electron. Ela fica em `apps/desktop` e cuida só de janela, bandeja, início automático, atalho global, notificações e ciclo de vida do servidor. O processo principal não tem regra de negócio; a janela usa `contextIsolation`, sem `nodeIntegration`, com preload mínimo; a interface é carregada por um esquema próprio (`app://study`).

## Consequências

- Um runtime só (TypeScript em tudo), sem Rust e sem o problema de empacotar um processo Node.
- Custo aceito: cerca de 390 MB sempre ligados. É o peso de que Pablo não gostava.
- A casca continua trocável (ver 0002): voltar ao Tauri depois não exige reescrever servidor nem interface.

## Em aberto

- **Empacotamento.** Só foi testado o `electron.exe` oficial sem empacotar. Um `.exe` próprio gerado por empacotador é outro arquivo, sem reputação, e pode ser bloqueado pelo Smart App Control. Padrão proposto: não empacotar na primeira versão (atalho que abre o Electron apontando para a pasta do app) e decidir em novo ADR quando o início automático for implementado.
- **Não verificado no teste:** ícone e menu da bandeja, fechar só esconder e segunda instância trazer a janela (exigem olho e clique).
