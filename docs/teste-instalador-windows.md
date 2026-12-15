# Roteiro do instalador Windows do Tino

Use um Windows 11 x64 limpo e descartável. O teste passa quando o Tino instalado abre, lê uma aula fictícia recém-criada e é removido sem deixar binários, atalhos, registro de desinstalação ou servidor rodando. O cofre deve sobreviver à remoção. O instalador NSIS é de um clique e por usuário. [ADR 0015](adr/0015-empacotamento-windows.md).

## 1. Preparar os arquivos

1. Separe o **instalador NSIS final** de um build autorizado. O comando `npm run dist` produz o artefato em `apps/desktop/out/installer`. Registre versão, commit de origem, hash SHA-256 e status de Authenticode. Uma pasta `win-unpacked` serve para diagnóstico, e o ensaio do NSIS exige o instalador final.
2. No host, use uma pasta dedicada `C:\Tino-QA\entrada` em local autorizado. Se escolher outro local, ajuste o `HostFolder` do arquivo `.wsb` ou o comando de cópia para a VM. Coloque nessa pasta somente o instalador e uma cópia da [fixture fictícia](../packages/server/scripts/fixtures/vault), com o nome `vault`.
3. Use uma conta de teste sem credenciais de produção e deixe o convidado sem rede externa no ensaio. No convidado, use `winver` para registrar a edição e o build, anote o estado do Smart App Control e confira se o SHA-256 coincide com o do host.

```powershell
$installer = 'C:\Tino-QA\entrada\Tino-Setup-0.1.0.exe' # Ajuste para o nome recebido.
Get-FileHash -LiteralPath $installer -Algorithm SHA256
Get-AuthenticodeSignature -LiteralPath $installer | Select-Object Status, StatusMessage
```

O card 122 observou o Smart App Control bloquear um executável temporário do NSIS e o `Tino.exe` desempacotado. Se uma política bloquear o artefato ou outro executável, pare naquela etapa e preserve o evento e o nome do arquivo. Mantenha as políticas do host e do convidado. A validação nesse cenário depende de um pacote que a política aceite. [Políticas do Windows](https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/operations/inbox-appcontrol-policies).

## 2A. Windows Sandbox

1. Use um host onde o Windows Sandbox já esteja habilitado e autorizado. Se estiver indisponível, use a opção Hyper-V.
2. Abra [`windows-sandbox-tino.wsb`](windows-sandbox-tino.wsb). Ele desativa rede, vGPU e redirecionamento da área de transferência. A pasta de entrada é a única compartilhada e abre somente para leitura.
3. Dentro do Sandbox, crie `C:\Tino-QA\trabalho` e copie `C:\Tino-QA\entrada\vault` para ela. Execute a seção 3 inteira na mesma sessão. Registre os resultados antes de fechar o Sandbox, pois o estado da sessão é descartado. [Configuração oficial](https://learn.microsoft.com/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-configure-using-wsb-file).

## 2B. VM Hyper-V

1. Use uma VM autorizada com Windows 11 x64 e uma conta local de teste. Use uma VM isolada, sem rede externa. No Gerenciador do Hyper-V, crie um ponto de verificação com a VM no estado limpo. [Pontos de verificação](https://learn.microsoft.com/en-us/virtualization/hyper-v-on-windows/user-guide/checkpoints).
2. Transfira somente a pasta `entrada` por uma ISO dedicada já preparada ou por PowerShell Direct, que dispensa rede e compartilhamento de pastas pessoais. O exemplo roda no **host**, em sessão de administração do Hyper-V já autorizada, e usa as credenciais do **convidado**. [PowerShell Direct](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/powershell-direct).

```powershell
$vm = 'Tino-QA' # Nome da VM descartável aprovada.
$session = New-PSSession -VMName $vm -Credential (Get-Credential)
try {
    Invoke-Command -Session $session -ScriptBlock {
        New-Item -ItemType Directory -Path 'C:\Tino-QA' -Force | Out-Null
    }
    Copy-Item -LiteralPath 'C:\Tino-QA\entrada' -Destination 'C:\Tino-QA' -Recurse -ToSession $session
} finally {
    Remove-PSSession -Session $session
}
```

3. Abra a área de trabalho do convidado pelo VMConnect. Crie `C:\Tino-QA\trabalho`, copie a fixture para essa pasta e execute a seção 3. Para repetir, guarde as evidências e volte ao ponto de verificação da VM descartável. [Conexão à VM](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/virtual-machine-connection).

## 3. Instalar, abrir, criar aula e desinstalar

Execute os passos abaixo no Windows convidado.

1. **Anote o estado inicial.** Confirme que o Tino está ausente da lista de apps e do menu Iniciar. Confirme que `Get-NetTCPConnection -State Listen -LocalPort 47821 -ErrorAction SilentlyContinue` não mostra nenhum processo escutando na porta.
2. **Instale.** Abra o instalador NSIS a partir de `entrada` pelo Explorador, sem elevar o usuário de teste. Confirme que o Tino aparece em **Configurações → Apps → Aplicativos instalados** e no menu Iniciar. Pelas propriedades do atalho, anote a pasta real de instalação. Confira `Tino.exe`, `resources\app.asar`, `resources\web\index.html` e `resources\server\main.mjs`. Se o instalador abrir o app automaticamente, confira a janela e use **Sair** na bandeja antes de relançar com a fixture.
3. **Abra com o orientador fictício.** Use os argumentos abaixo com o caminho real do executável. Confira que a janela abre, o índice fica pronto e a Trilha mostra “Curso de exemplo”. Feche a janela pelo X e reabra pelo item **Abrir** da bandeja.

```powershell
$exe = "$env:LOCALAPPDATA\Programs\Tino\Tino.exe" # Exemplo. Use o caminho conferido.
$work = 'C:\Tino-QA\trabalho'
$vault = Join-Path $work 'vault'
$index = Join-Path $work 'indice.sqlite'
$logs = Join-Path $work 'logs'
& $exe --tutor fake --port 47821 --data-dir $vault --index-file $index --log-dir $logs
# Depois de abrir, aguarde index.state = ready.
Invoke-RestMethod 'http://127.0.0.1:47821/health' | Select-Object app, pid, index
```

4. **Crie uma aula fictícia.** A fixture tem “Terceira” planejada e ainda sem arquivo. Crie o Markdown no cofre fictício. O tutor de teste demonstra o chat. A criação manual permite verificar a leitura e a indexação da aula sem chamar um modelo.

```powershell
$lesson = Join-Path $vault 'cursos\exemplo\03-terceira.md'
if (Test-Path -LiteralPath $lesson) { throw 'Use uma cópia limpa da fixture.' }
@'
---
title: Terceira
summary: Uma aula fictícia de instalação.
objective: Distinguir cálculo e efeito.
minutes: 10
concepts:
  - exemplo
exercise:
  kind: explicar
  prompt: Explique a diferença entre calcular e agir.
  rubric:
    criteria:
      - Distingue cálculo de efeito.
check:
  question: O cálculo altera o ambiente?
  answer: O cálculo puro preserva o ambiente.
---
## Explicação

Esta aula foi criada no ensaio do instalador. Somar dois números é um cálculo.

## Exemplo

Somar 2 e 3 resulta em 5. Gravar o resultado em um arquivo é um efeito.
'@ | Set-Content -LiteralPath $lesson -Encoding UTF8
```

5. **Confira a aula e a persistência.** Volte à Trilha e abra “Terceira”. Confira a explicação e o exercício. Se a Trilha estiver desatualizada, saia pela bandeja, relance com os mesmos argumentos e confira de novo. Em ambos os casos, a rota abaixo deve devolver HTTP 200 com o título “Terceira”. Anote se a tela precisou ser relançada.

```powershell
(Invoke-RestMethod 'http://127.0.0.1:47821/api/courses/exemplo/lessons/03-terceira').lesson.title
Get-FileHash -LiteralPath $lesson -Algorithm SHA256
```

6. **Remova pelo Windows.** Use **Sair** na bandeja, aguarde o fim do processo e confira que a porta parou de escutar. Em **Configurações → Apps → Aplicativos instalados → Tino**, selecione **Desinstalar**. Confira a ausência do Tino na lista de apps, no menu Iniciar e nos atalhos da Área de Trabalho. Confirme que `Tino.exe` e `resources` sumiram da pasta real de instalação e que a aula mantém o hash. Registre separadamente qualquer perfil, índice ou log preservado. Encerre a sessão descartável após guardar o resultado.

## Registro do resultado

Anote ambiente, versão e hash do artefato, estado da política de execução e resultado de cada passo como **passou**, **falhou** ou **bloqueado**. Ao falhar, guarde a mensagem, o horário e qual arquivo foi afetado. Para bloqueio de política, procure o evento **3077** em **Visualizador de Eventos → Aplicativos e Serviços → Microsoft → Windows → CodeIntegrity → Operational**. Para erro do servidor, guarde o `server.log` do perfil do Electron e os logs da fixture, se existirem.

O diagnóstico de referência está em `Shared/tino-time/mockups/122/relatorio.md`. Registre à parte a execução com Smart App Control ativo. Um teste funcional sob outra política deixa essa compatibilidade em aberto.
