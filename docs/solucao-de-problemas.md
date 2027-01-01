# Solução de problemas

[English](troubleshooting.md)

A maior parte dos problemas tem uma causa simples. Veja abaixo o que fazer em cada caso. Se a sua dúvida não for um problema, veja as [perguntas frequentes](perguntas-frequentes.md).

## O Windows avisa ou bloqueia o app

O Tino não tem assinatura digital. Por isso, o SmartScreen pode mostrar um aviso quando você baixa ou abre o programa. Se você baixou do repositório oficial do Tino, pode escolher continuar. Se não reconhece a origem do arquivo, não execute.

O Smart App Control, comum em Windows 11 novo, é mais rígido: ele bloqueia programas sem assinatura que ainda não conhece e não tem uma exceção por aplicativo. Nesse caso, o instalador é bloqueado. Use o zip portátil que vem na mesma versão:

1. Baixe o arquivo `Tino-<versão>-win.zip` na seção **Assets** da versão.
2. Extraia para uma pasta em que você possa gravar, por exemplo `%LOCALAPPDATA%\Programs\Tino`.
3. Abra o `Tino.exe` que está dentro da pasta.

O zip passa pelo Smart App Control porque traz o `electron.exe` original, cujo arquivo o Windows já conhece. O limite é visual: o ícone e as propriedades do arquivo mostram Electron. A janela, a bandeja e o nome continuam Tino.

O instalador NSIS funciona nas máquinas em que o Smart App Control está desligado. Com a proteção ligada, o Windows bloqueia o instalador e o app que ele instala.

## Conferir o download

1. Na [página oficial de versões](https://github.com/pablozr/tino/releases), baixe `SHA256SUMS.txt` em **Assets** da mesma versão do instalador ou do zip. Abra o texto no Bloco de Notas.
2. Na pasta do download, abra o PowerShell e rode apenas o comando do arquivo que você baixou. Troque o nome do exemplo pelo nome exato do arquivo. Para o zip, faça isso antes de extrair.

   ```powershell
   Get-FileHash -Algorithm SHA256 -LiteralPath '.\Tino-Setup-0.1.0.exe' | Select-Object -ExpandProperty Hash
   Get-FileHash -Algorithm SHA256 -LiteralPath '.\Tino-0.1.0-win.zip' | Select-Object -ExpandProperty Hash
   ```

3. Compare os 64 caracteres com a linha do mesmo arquivo em `SHA256SUMS.txt`. Maiúsculas e minúsculas são equivalentes. Se houver diferença, não execute nem extraia o arquivo. Baixe de novo da página oficial e repita a conferência.

A soma SHA-256 ajuda a detectar um download alterado ou incompleto. Ela não substitui uma assinatura digital.

## O login do Claude não funciona

O Tino usa o login do Claude Code, com a conta da sua assinatura. Na primeira vez, ou se o login tiver vencido:

1. Abra o Terminal.
2. Execute `claude auth login`.
3. Entre com a conta da sua assinatura do Claude.
4. Volte para o Tino.

Se o Tino continuar dizendo que você não entrou, confira no Terminal com `claude auth status`. Feche e abra o Tino de novo depois de entrar.

## O app não abre ou avisa que a porta está ocupada

O Tino usa uma porta local para falar com o servidor que lê e grava seus estudos. Se outro programa estiver usando a mesma porta, a janela mostra **O Tino não conseguiu iniciar o servidor local** e explica qual porta está ocupada.

1. Feche o programa que está usando essa porta.
2. Clique em **Tentar de novo**.

Se o servidor cair ou a porta estiver ocupada, o ícone do Tino perto do relógio também oferece **Tentar religar o servidor**. Se o servidor falhar por outro motivo, a mesma tela oferece **Tentar de novo**. Se o problema continuar, saia direto pela bandeja e abra o aplicativo de novo:

1. Clique com o botão direito no ícone do Tino perto do relógio e escolha **Sair**.
2. Abra o Tino de novo.

Fechar a janela no **X** só oculta o app: o Tino continua aberto na bandeja, com o servidor rodando. Para encerrar de verdade, use **Sair** no ícone.

## O Tino está sem internet

Sem conexão, você ainda pode:

- abrir o Tino e ver a sessão do dia na tela **Agora**;
- abrir e ler as aulas que já estão salvas no computador;
- continuar escrevendo na **Conversa**: o rascunho fica na caixa de mensagem, mesmo se você recarregar a página.

Na **Conversa**, a caixa de mensagem mostra **"Sem internet. Você pode continuar escrevendo e enviar quando a conexão voltar."** e o botão de enviar fica desativado. Quando a conexão voltar, o envio é manual: você envia o texto que ficou na caixa. O Tino não envia o rascunho sozinho.

O orientador, a correção de respostas escritas, a pesquisa e o download de atualizações precisam de internet. A conferência de uma alternativa marcada é feita no próprio computador. Veja também [A atualização falhou](#a-atualização-falhou).

## A atualização falhou

O Tino instalado procura atualizações ao abrir e a cada 4 horas. Ele baixa a versão nova em segundo plano e instala quando você sai com o **Sair** no ícone do Tino, com **Guardados** ou **Configurações** abertas. Fechar a janela no **X** só oculta o app e não instala a atualização.

Quando ela está pronta, um pop-up oferece **Atualizar agora**: o Tino fecha e abre de novo já atualizado, e o texto que você ainda não enviou se perde. Se houver uma resposta ou gravação em curso, ele pede para esperar e tentar de novo. **Depois** fecha o aviso até a próxima abertura.

Se a consulta ou o download falhar, por exemplo sem internet, com o servidor fora do ar ou com o arquivo corrompido, o Tino não instala nada. Você continua na versão atual, com os seus estudos, e ele tenta de novo na próxima checagem. Para tentar na hora no app instalado, abra **Configurações > Sobre** e clique em **Procurar atualização**. Se não der, aparece **"Não foi possível procurar uma atualização. Tente de novo."**

O zip portátil não se atualiza sozinho: ele só avisa quando há uma versão nova. Em **Configurações > Sobre**, **Procurar atualização** mostra a versão disponível e o link para baixar na página da versão. Para atualizar, baixe o zip novo na release. Os estudos ficam fora da pasta do programa e não são afetados.

## A tela do Tino parou de funcionar ou não está respondendo

Quando a tela do app fecha sozinha ou trava, o Tino mostra uma caixa de aviso nativa com o título **Tino**. A mensagem é **"A tela do Tino parou de funcionar."** numa queda ou **"A tela do Tino não está respondendo."** num travamento. O detalhe diz: **"Você pode recarregar a tela ou fechar o Tino. Alterações não salvas podem ser perdidas."** Os botões são **Recarregar** e **Fechar**.

**Recarregar** tenta abrir a tela de novo. Se a tela continuar travada ou não voltar, escolha **Fechar** no aviso ou **Sair** no ícone do Tino perto do relógio e abra o Tino de novo. O que já estava salvo na pasta dos estudos continua lá; alterações que ainda não tinham sido salvas podem se perder.

A falha também fica registrada no log de diagnóstico, em `%APPDATA%\Tino\diagnostics\server.log`, com a hora em UTC e uma linha como `renderer unresponsive` ou `renderer crashed`. O log não guarda mensagens do aluno, senhas nem conteúdo do estudo. Veja [Onde ficam os estudos e os logs](#onde-ficam-os-estudos-e-os-logs).

## Onde ficam os estudos e os logs

Seus estudos ficam em `C:\Users\<seu usuário>\Documents\Tino`. A pasta fica fora da pasta do programa, então atualizar ou desinstalar o Tino não apaga o que você estudou.

Os logs técnicos de uso ficam em `%LOCALAPPDATA%\Tino\logs`. Eles guardam dados técnicos das execuções, como papel do agente, modelo, tokens, custo estimado, tempo e resultado das ferramentas, sem o texto dos seus estudos.

O diagnóstico do app fica em `%APPDATA%\Tino\diagnostics`, no arquivo `server.log`. Ele guarda a hora em UTC, o estado do servidor local e o motivo técnico quando a tela cai ou trava (por exemplo, `renderer unresponsive` ou `renderer crashed`). Também não guarda mensagens do aluno, senhas nem conteúdo do estudo. O Tino mantém até cinco arquivos de 1 MB cada, contando o atual.

No app instalado, **Configurações > Sobre** tem os botões **Abrir pasta dos estudos** e **Abrir pasta de logs** (este abre a pasta de diagnóstico). A página [Privacidade](privacidade.md) explica o que fica no computador e o que é enviado.
