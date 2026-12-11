# Marcas dos provedores

Arquivos copiados sem alteração dos kits oficiais, em 11/12/2026. Nada é carregado da internet: a tela lê o desenho
destes arquivos na hora do build (`ProviderLogo.tsx`).

| Arquivo | Origem | Regras |
| --- | --- | --- |
| `claude-spark-clay.svg` | Kit de imprensa da Anthropic, https://www.anthropic.com/press-kit, pasta "Claude logos/3 Claude Spark/SVG" | Anthropic Trademark Guidelines, https://assets.claude.com/f7874b435aabdaee5f836e888b4439b9b56a934b.pdf |
| `openai-blossom-white.svg` | Logos da OpenAI, https://cdn.openai.com/brand/OpenAI-Logos-2025.zip, "OpenAI-white-monoblossom.svg" | OpenAI Design Guidelines, https://openai.com/brand/ |

Como o tino segue as regras:
- O desenho, a proporção e a área de respiro são os dos arquivos; o teste `ProviderLogo.test.tsx` confere que o traço é o mesmo.
- Cor: a faísca do Claude fica sempre na cor Clay (#D97757). A flor da OpenAI fica só em branco ou preto: branca no tema escuro e na cor de texto do sistema no alto contraste.
- Uso só para indicar o provedor que responde, ao lado do nome, menor que a marca do tino, sem sugerir parceria ou patrocínio.
