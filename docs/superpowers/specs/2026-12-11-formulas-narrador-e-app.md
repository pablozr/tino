# Fórmulas: Narrador, app empacotado e cópias do KaTeX

Conferência do card 183, pendência do PR #117 (card 180). Tudo com dados fictícios: a aula "04 · Replicação com líder" do cofre de teste, com fórmula na linha, dois blocos (um longo), "R$ 5 e R$ 10" e uma fórmula com erro. Servidor com tutor falso. Nenhum dado real foi aberto.

## Narrador do Windows

Windows 11 (26300), Narrador com as configurações padrão. Cada fórmula recebeu o foco e a fala foi copiada com Narrador+Ctrl+X ("copiar a última frase falada"). Texto exato:

| Fórmula | O Narrador fala |
|---|---|
| Na linha: `W + R > N` | "Equação cap w plus cap r is greater than cap n" |
| Bloco: `W + R > N` e `W > N/2` | "Equação cap w plus cap r is greater than cap n e cap w is greater than cap n over 2" |
| Na linha: `p` | "Equação p" |
| Bloco longo (soma binomial) | "Equação cap p of open paren perda close paren is equal to the sum from k is equal to cap w to cap n of cap n choose k p to the k -th power times open paren 1 minus p close paren raised to the cap n minus k power is equal to 5 choose 3 p cubed …" |

- O Narrador lê a estrutura: fração, soma com limites, potência, combinação. Não soletra o LaTeX.
- A palavra "Equação" vem em português. O conteúdo da fórmula vem em inglês, porque o idioma da leitura de matemática do Narrador está no padrão. É uma configuração do Windows (Configurações de leitura de matemática), fora do app.
- Texto dentro da fórmula (`\text{perda}`) é lido como está, em português.
- Na árvore de acessibilidade do Chromium, cada fórmula aparece como `MathMLMath` com a estrutura dentro. O Narrador lê a partir dela.

## App empacotado

Build `electron-builder --dir` (Windows x64, sem instalador), Electron 45.6.1 / Chrome 156. A cópia de teste usou pasta de perfil fictícia, e o perfil real do app não foi tocado.

- As quatro fórmulas aparecem desenhadas como no navegador: 4 elementos `<math>` com a anotação LaTeX.
- "R$ 5 por réplica e R$ 10" continua texto.
- A fórmula inválida `\frac{N}{` aparece como código, com o texto original.
- O Smart App Control do Windows não bloqueou a cópia sem assinatura.

## Duas cópias do KaTeX (decisão: manter)

| Quem usa | Versão | Onde entra no pacote |
|---|---|---|
| Aula (`rehype-katex` 7.0.1, `micromark-extension-math` 3.1.0) | 0.16.47 | no `index.js` |
| Mermaid 12.4.1 | 0.18.10 | arquivo separado `katex-*.js`, cerca de 77 kB gzip (259 kB sem compressão) |

- O arquivo do Mermaid só é baixado quando um diagrama tem fórmula. Aula com fórmula fora de diagrama não o carrega.
- Unificar exigiria `overrides` forçando 0.18 nos plugins da aula, que pedem `^0.16` mesmo na versão mais nova. O teste funcionou (um arquivo a menos, `index.js` +0,3 kB gzip), mas o `npm ls` acusa versão inválida. Por isso ficou como está.
- Rever quando `rehype-katex` aceitar `^0.18`.
