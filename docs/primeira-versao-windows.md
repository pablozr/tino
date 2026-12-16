# Primeira versão do Tino para Windows

Este é o checklist e o rascunho de notas para a primeira publicação no GitHub. A versão definitiva vem do commit escolhido e aprovado para publicação por Pablo. A versão declarada no pacote desktop ao preparar este rascunho era `0.1.0`. [Versão do desktop](../apps/desktop/package.json) · [Fluxo de releases](../CONTRIBUTING.md#releases).

## Checklist de publicação

- [ ] **Escolher o commit e a versão.** Conferir a versão em `apps/desktop/package.json`, as checagens do commit escolhido e os PRs que realmente entraram. Gerar as notas com `node scripts/release-notes.ts --notes --ref <commit>` e atualizar o rascunho abaixo a partir desse resultado. [Changelog](../CHANGELOG.md).
- [ ] **Preparar o instalador final.** No commit aprovado, usar `npm run dist` para produzir `apps/desktop/out/installer/Tino-Setup-<versão>.exe`. Registrar nome, tamanho, commit, hash SHA-256 e estado da assinatura do arquivo que será enviado. [Empacotamento Windows](adr/0015-empacotamento-windows.md).
- [ ] **Testar esse mesmo arquivo.** Executar o roteiro em Windows 11 x64 limpo, no Windows Sandbox ou em uma VM Hyper-V autorizada. Registrar instalação, abertura, leitura da aula fictícia e desinstalação, com a pasta dos estudos preservada. Registrar o estado do Smart App Control. Se a política bloquear algum executável, anotar o bloqueio e o arquivo afetado. [Roteiro do instalador](teste-instalador-windows.md).
- [ ] **Revisar as notas e os links.** Conferir o nome do instalador, o requisito de login para o orientador real, o aviso de app sem assinatura e o link da demonstração. Os links nas notas usam o repositório no GitHub. Ao publicar, fixe-os na referência da versão testada. [Demonstração com uma pasta dos estudos fictícia](demo-cofre-exemplo.md).
- [ ] **Levar o pacote para a decisão de Pablo.** Apresentar o resultado do ensaio, os bloqueios encontrados e o aviso de assinatura. Após aprovação, a pessoa responsável segue o fluxo de release e confere se o instalador publicado tem o mesmo SHA-256 do arquivo ensaiado. [Fluxo de releases](../CONTRIBUTING.md#releases).

## Rascunho das notas para o GitHub

### Tino para Windows

O Tino organiza seus estudos em uma sessão diária, com aulas, exercícios corrigidos e revisão espaçada. A Trilha mostra o progresso por assunto. Você também pode conversar com o orientador e guardar links para estudar depois.

- **Aulas e revisão.** Aulas com diagramas, exemplos e código colorido. Depois dos exercícios, veja a correção e revise os cartões conforme o agendamento.
- **Conversa.** Veja a resposta chegar aos poucos. Ao apertar **Parar**, o Tino mantém a parte que já chegou na conversa.
- **Acessibilidade.** Navegação por teclado, avisos de resposta para leitores de tela e suporte a cores de alto contraste em controles e diagramas Mermaid.

**Instalação.** Use o instalador para Windows 11 x64 da seção **Assets**. Ele é instalado para a conta atual do Windows. Para usar o orientador real, abra o terminal, execute `claude auth login` e entre com a conta da sua assinatura do Claude. Depois volte ao Tino.

**Aviso do Windows.** O instalador não tem assinatura digital. O SmartScreen pode mostrar um aviso, e o Smart App Control pode bloquear a execução. Em caso de bloqueio, mantenha a política do Windows e anote a mensagem e o nome do arquivo afetado.

**Experimente com dados fictícios.** A demonstração roda a partir do repositório no navegador, sem login no Claude. [Roteiro da demo](https://github.com/pablozr/tino/blob/main/docs/demo-cofre-exemplo.md) · [Changelog](https://github.com/pablozr/tino/blob/main/CHANGELOG.md).
