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

## Consultar a privacidade

Abra **Privacidade** no pé da barra lateral. O aviso resume o que fica no cofre, o que é enviado ao Claude e quando o Tino consulta a web.

Os arquivos de estudo ficam na pasta do cofre. O orientador, a correção e a autoria enviam ao Claude os dados necessários para a tarefa. A pesquisa e a consulta de títulos dos links guardados acessam a web. Para ver os detalhes por tipo de dado, abra **Ver o mapa completo** no aviso ou consulte o [mapa de privacidade](mapa-privacidade.md).
