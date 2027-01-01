# Acessibilidade

O Tino funciona com teclado, com o Narrador do Windows e com o alto contraste. Esta página reúne o que foi conferido nas auditorias de 11/12/2026 e o que ainda tem limite.

## Teclado

Todo o caminho do dia funciona sem mouse: Agora, aula, exercício, revisão, trilha e conversa.

- O primeiro Tab da página é **Pular para o conteúdo**. Ao trocar de tela, o foco vai para o título, ou para a caixa de mensagem na Conversa e no Estudo.
- Na tela **Agora**, Enter aciona o botão principal. Se o foco estiver em outro controle, Enter vale para ele. Enquanto uma aula é escrita, o leitor de tela anuncia o começo, o fim e a falha. Se o botão usado sumir, o foco vai para o título do passo.
- Em **Sessão de hoje**, recolhida na mesma tela, a lista é uma parada só de Tab. Use j/k ou as setas para escolher a linha e Enter para abrir.
- Na **aula**, Enter em [1] leva o foco à nota de rodapé, e "Voltar à referência" devolve à marca. O índice "Nesta aula" pula para a seção e leva o foco com ele.
- No **diagrama ampliado**, o Tab fica no botão Fechar, e Esc devolve o foco a Ampliar.
- Em **Copiar**, um aviso anuncia "Código copiado".
- No **exercício**, as opções são uma parada só de Tab: 1, 2 e 3 marcam a opção **na ordem em que ela aparece na tela** e levam o foco. Para enviar, escreva o porquê ou marque **Não sei explicar**; enquanto falta isso, os botões de certeza ficam desligados e o campo lê o motivo. Alt+1, Alt+2 e Alt+3 marcam a certeza e **enviam a resposta na hora**, sem pedir outro Enter. Em exercícios com pergunta sobre o raciocínio, a seção Nota fica escondida enquanto a pergunta está aberta: aparece **"Antes da correção, uma pergunta sobre o seu raciocínio"**, com a pergunta, uma caixa de resposta e os botões **Enviar** e **Pular e ver a correção**. Ao enviar a resposta do exercício, o foco vai para a caixa de resposta da pergunta; depois de responder ou pular, o foco vai para a seção **Nota**. A primeira resposta define a nota, e a segunda resposta à pergunta não altera a nota.
- Na **revisão**, 1 a 3 marcam a opção na ordem da tela, e Alt+1 a Alt+3 marcam a certeza e enviam o cartão de seleção na hora. Depois da conferência, aparece o que uma boa resposta traz, com a explicação quando houver; o foco vai para **Próximo cartão**, que lê esses critérios, e Enter avança. Esc volta a Agora.
- No **cartão de texto** da revisão, Alt+1 a Alt+3 enviam a resposta, e Ctrl+. responde **Não sei**. Os critérios aparecem, o foco vai para **Próximo cartão**, e Enter avança.
- No caminho das aulas do **Estudo**, cada aula é um botão que abre e fecha com Enter. Dentro dela, Enter em **respostas** mostra a lista. O link da aula a rever antes da próxima é lido com o motivo.
- No fim da revisão, o foco vai para **Revisão concluída**.
- Os atalhos têm nome acessível nos pontos medidos, então o leitor de tela anuncia a tecla.

A auditoria de 11/12 contou 143 teclas e 3 perdas de foco no começo. Depois dos ajustes, o mesmo roteiro não perdeu foco e o caminho ficou mais curto: 121 teclas, sem contar um cartão novo. [Auditoria de teclado](superpowers/specs/2026-12-11-auditoria-teclado.md)

## Zoom

- Na janela do app, **Ctrl +** (ou **Ctrl =**) aumenta o zoom, **Ctrl -** diminui e **Ctrl 0** volta a 100%. Cada toque muda meio nível.
- Com o zoom em 200%, o seletor de provedor, modelo e esforço, na **Conversa** e no **Estudo**, cabe na janela e rola por dentro. Rolar com a roda do mouse além do fim ou do começo do painel não move o conteúdo atrás nem o painel.
- Quando um aviso novo no topo muda a altura da tela, o painel se ajusta e mantém a opção com foco à vista.
- Limites: o comportamento a 200% foi medido no Electron isolado, em janela de 1024x700. Não foi testado no app instalado, com leitor de tela nem acima de 200%. A correção da roda do mouse também foi medida só no Electron; os testes de página não fazem layout nem rolagem.

## Narrador do Windows

- Cada fórmula chega ao leitor de tela como matemática (MathML), com a estrutura. O Narrador lê fração, potência, soma e combinação, e não soletra o LaTeX.
- Exemplo: `W + R > N` é lido como "Equação cap w plus cap r is greater than cap n".
- A palavra "Equação" sai em português. O conteúdo da fórmula sai em inglês porque o idioma de leitura de matemática do Narrador está no padrão do Windows. É uma configuração do Windows, não do Tino.
- Texto dentro da fórmula, como `\text{perda}`, é lido como está.
- Valores como "R$ 5" continuam texto.
- Se a fórmula tiver erro, o Tino mostra o LaTeX original como código.

A conferência foi feita no app empacotado: as fórmulas aparecem iguais às do navegador. [Fórmulas no Narrador e no app](superpowers/specs/2026-12-11-formulas-narrador-e-app.md)

## Alto contraste do Windows

- O Tino segue as cores do sistema no alto contraste: texto, fundo, borda e contorno de foco vêm do tema do Windows.
- Nas telas conferidas (Hoje, atual Agora; Quadro, atual Guardados; Conversa, Estudo, Trilha, Aula e Revisão), o contorno de foco aparece nos dois temas.
- Na revisão, a opção escolhida troca o ícone, não só a cor. No caminho das aulas, o estado de cada aula tem ícone e palavra.
- Blocos de código e tabelas da aula têm borda e continuam legíveis.
- Diagramas do Mermaid seguem a paleta do Windows e continuam como imagem. As ilustrações em SVG livre conservam as cores próprias.
- Limite: a auditoria usou a emulação do Chrome nos temas escuro e claro, não os temas reais do Windows (Aquático, Deserto, Crepúsculo, Céu noturno) nem o app desktop. Falta a conferência manual. [Auditoria de alto contraste](superpowers/specs/2026-12-11-auditoria-alto-contraste.md)

## Fórmulas e diagramas nas aulas

- No Markdown da aula, uma fórmula vai entre dois pares de cifrões: `$$W + R > N$$` na linha, ou cada par em uma linha própria para destacar.
- O Tino desenha a fórmula em MathML. Quem usa o Narrador ouve a estrutura.
- Diagramas são imagens. O alto contraste não troca as cores de dentro de um desenho; no Mermaid, o Tino redesenha com a paleta do Windows.
- O desenho tem um nome para o leitor de tela.

Para o passo a passo, veja [Ler e escrever fórmulas nas aulas](uso.md#ler-e-escrever-fórmulas-nas-aulas).
