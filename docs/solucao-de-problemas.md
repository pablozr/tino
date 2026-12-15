<!-- Ajustar quando entrarem: zip e Smart App Control (#205), falha de atualização (#224, card 303), porta ocupada e Tentar de novo (card 296), logs de diagnóstico (card 300) e botões das pastas (cards 305 e 306). -->

# Solução de problemas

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
   Get-FileHash -Algorithm SHA256 -LiteralPath '.\Tino Setup 0.1.0.exe' | Select-Object -ExpandProperty Hash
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

Se o servidor falhar por outro motivo, a mesma tela oferece **Tentar de novo**. Se o problema continuar, saia direto pela bandeja e abra o aplicativo de novo:

1. Clique com o botão direito no ícone do Tino perto do relógio e escolha **Sair**.
2. Abra o Tino de novo.

Fechar a janela no **X** só oculta o app: o Tino continua aberto na bandeja, com o servidor rodando. Para encerrar de verdade, use **Sair** no ícone.

## A atualização falhou

O instalador procura atualizações ao abrir e a cada 4 horas. Ele baixa a versão nova em segundo plano e instala quando você sai com o **Sair** no ícone do Tino, com o **Quadro** ou as **Configurações** abertas. Fechar a janela no **X** só oculta o app e não instala a atualização.

Se a consulta ou o download falhar, por exemplo sem internet, com o servidor fora do ar ou com o arquivo corrompido, o Tino não instala nada. Você continua na versão atual, com os seus estudos, e ele tenta de novo na próxima checagem.

O zip portátil não se atualiza sozinho: ele só avisa quando há uma versão nova. Para atualizar, baixe o zip novo na release. Os estudos ficam fora da pasta do programa e não são afetados.

## Onde ficam os estudos e os logs

Seus estudos ficam em `C:\Users\<seu usuário>\Documents\Tino`. A pasta fica fora da pasta do programa, então atualizar ou desinstalar o Tino não apaga o que você estudou.

Os logs de diagnóstico ficam em `%APPDATA%\Tino\diagnostics`. O arquivo `server.log` guarda apenas a hora em UTC e o estado do servidor local, sem mensagens do aluno, senhas ou conteúdo do estudo. O Tino mantém até cinco arquivos de 1 MB cada, contando o atual.
