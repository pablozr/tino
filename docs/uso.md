# Aulas, revisão e privacidade no Tino

## Ler e escrever fórmulas nas aulas

No Markdown da aula, coloque a fórmula em LaTeX entre dois pares de cifrões. Use `$$x^2 + y^2 = z^2$$` no meio de uma frase ou coloque cada par de cifrões em uma linha própria para destacar a fórmula.

```markdown
$$
\frac{a}{b}
$$
```

O Tino desenha a fórmula em MathML, que expõe sua estrutura ao leitor de tela. O Narrador do Windows reconheceu frações, somas e potências no teste do app empacotado. A fala seguiu o idioma de matemática do Narrador. [Conferência com o Narrador e o app empacotado](superpowers/specs/2026-12-11-formulas-narrador-e-app.md)

Valores como `R$ 5` continuam como texto. Se o Tino não conseguir interpretar uma fórmula, ele mostra o LaTeX original como código. Na conversa, a expressão aparece como texto.

## Revisar quando não há aula nova

Quando a sessão tem revisões e nenhuma aula nova, a tela **Hoje** mostra **Hoje é dia de revisão**, a quantidade de cartões e o tempo estimado. Se o próximo item pendente for uma revisão, clique em **Começar a revisão** para abrir os cartões.

## Catálogo local de motores

O servidor entrega o catálogo ao seletor em `GET /api/engines`. Cada opção de modelo traz os níveis de esforço oferecidos pelo Tino. O valor `default` representa o esforço padrão do motor.

O Codex também informa `loginStatus`, separado da instalação. O Tino consulta `codex login status` com limite de dois segundos para identificar o login por conta ChatGPT. Requisições simultâneas compartilham a consulta e o resultado é reutilizado por cinco segundos. Falha na consulta, modo de autenticação diferente ou CLI ausente retornam `unknown`. O Tino não abre arquivos de credenciais nem repassa a saída do comando. [Referência do comando](https://learn.chatgpt.com/docs/developer-commands?surface=cli#codex-login)

O Claude informa o mesmo campo consultando o JSON de `claude auth status` na CLI instalada no PATH. Só o login por conta Claude confirma `logged_in`. Sem a CLI, com outro modo de autenticação ou com falha, o estado é `unknown`. Vale o mesmo limite e reaproveitamento da consulta. O Tino devolve só o estado, sem ler arquivos de credenciais. [Comando do Claude Code](https://code.claude.com/docs/en/cli-reference#cli-commands)

- **Claude** lista os modelos da configuração local, com o do chat em primeiro lugar. O seletor reúne apelidos e IDs da mesma versão em uma opção. Uma preferência antiga com apelido é resolvida para o ID da versão que aparece no catálogo. O Sonnet 5.5 oferece `low`, `medium` e `high`, e as demais opções ficam com o esforço padrão. [Modelos do Claude Code](https://code.claude.com/docs/en/model-config#model-aliases) · [Esforço no Claude](https://platform.claude.com/docs/en/build-with-claude/effort)
- **Codex** tem uma lista fixa para o seletor, GPT-6.2 Sol e GPT-6.2 Astra, ambos com `default`, `low`, `medium` e `high`. O estado de instalação vem do executável encontrado pelo servidor. O catálogo aparece mesmo sem instalação ou login. [Modelos no Codex](https://learn.chatgpt.com/docs/models) · [Configuração do esforço](https://learn.chatgpt.com/docs/config-file/config-reference)

As opções descrevem o catálogo local. O acesso a cada modelo depende da conta e do cliente, e esta rota não comprova acesso nem altera o motor em uso.

### Preferência local do seletor

`GET /api/engines/preference` devolve `{ preference: null }` se não houver escolha válida no catálogo atual.
`POST /api/engines/preference` aceita um JSON com `engineId`, `modelId` e `effort` e devolve `{ preference }`.
Uma combinação fora do catálogo devolve 400 e conserva a escolha anterior. O catálogo inclui os modelos do Codex mesmo quando o executável está ausente. O estado da instalação continua vindo de `GET /api/engines`.

A preferência fica em `%LOCALAPPDATA%/Tino/engine-preference.json` por padrão, por usuário da máquina. Para isolar uma instância, use `--engine-preference-dir <pasta>` ou `TINO_ENGINE_PREFERENCE_DIR` com uma pasta fora da pasta dos estudos. O servidor lê e grava `engine-preference.json` nessa pasta.
A escolha fica salva, mas por padrão a conversa continua usando o modelo configurado do Claude. Para aplicar a preferência salva, inicie o servidor com `VITE_TINO_ENGINE_PICKER=1`. Para usar o Codex, ative também o piloto, que vale só para a conversa e vem desligado. Veja [Provedores e modelos](../README.md#providers-and-models) (em inglês).

### Idioma

Em **Configurações**, na seção **Idioma**, escolha **Português** ou **English**. As telas trocam na hora. Cursos, aulas e conversas que já existem ficam no idioma em que foram escritos.

A primeira abertura grava o idioma: português se já houver estudos ou se o Windows estiver em português, e inglês nos outros casos. `GET /api/language` devolve `{ language }`, e `POST /api/language` troca entre `pt` e `en`. Com `TINO_LANGUAGE_CHOICE=0` no servidor, o `GET` devolve `pt`, o `POST` devolve 404 e nada é gravado.

A escolha fica em `language.json`, na mesma pasta de `engine-preference.json`. Os termos em inglês estão no [glossário em inglês](glossary.md). Em desenvolvimento, `npm run dev` e `npm run desktop` guardam essas escolhas em `.cache/preferencia-dev`, separadas das do Tino instalado.

## Atualizar e desinstalar

**Instalador.** O Tino instalado confere se há versão nova ao abrir e a cada 4 horas. A atualização baixa em segundo plano e é instalada quando você escolhe **Sair** no ícone do Tino perto do relógio, com o **Quadro** ou as **Configurações** abertas, depois que o servidor para. Quando a atualização está pronta, o aviso também oferece **Reiniciar agora** se o **Quadro** ou as **Configurações** estiverem abertos e não houver uma atividade de estudo em andamento. Fechar a janela no **X** só oculta o app: para sair de verdade, use **Sair**. Se houver uma atividade de estudo, uma gravação ou uma tela desconhecida aberta, a instalação espera a próxima saída. Em **Configurações > Sobre**, **Procurar atualização** tenta de novo na hora; se falhar, aparece **"Não foi possível procurar uma atualização. Tente de novo."**

**Zip portátil.** O zip não se atualiza sozinho: ele só avisa que há versão nova e mostra o link da release para baixar e trocar a pasta à mão. Em **Configurações > Sobre**, **Procurar atualização** também mostra a versão disponível e o link para baixar.

**Desinstalar.** Abra Configurações do Windows, Aplicativos, Tino e escolha Desinstalar. Isso remove o app, não os seus estudos.

**Onde ficam os dados.** Os estudos ficam em `Documentos\Tino`. O índice, os logs técnicos de uso, a preferência de provedor e o idioma ficam em `%LOCALAPPDATA%\Tino`. O diagnóstico do app, que também registra falhas da tela, fica em `%APPDATA%\Tino\diagnostics`. Nada disso está na pasta de instalação, então atualizar ou desinstalar não apaga seus estudos. No app instalado, **Configurações > Sobre** tem **Abrir pasta dos estudos** e **Abrir pasta de logs** (este abre a pasta de diagnóstico).

## Consultar a privacidade

Abra **Privacidade** no pé da barra lateral. O aviso resume o que fica na pasta dos estudos, o que é enviado ao Claude e quando o Tino consulta a web.

Os arquivos de estudo ficam na pasta dos estudos. O orientador, a correção e a autoria enviam ao Claude os dados necessários para a tarefa. A pesquisa e a consulta de títulos dos links guardados acessam a web. Para ver os detalhes por tipo de dado, abra **Ver o mapa completo** no aviso ou consulte o [mapa de privacidade](mapa-privacidade.md).

## Perguntas frequentes

As dúvidas mais comuns estão nas [perguntas frequentes](perguntas-frequentes.md).
