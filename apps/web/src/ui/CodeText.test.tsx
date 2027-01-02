import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CodeText } from "./CodeText.tsx";

const render = (text: string, oneLine = false) => renderToStaticMarkup(<CodeText oneLine={oneLine}>{text}</CodeText>).replace(/ class="[^"]*"/g, "");

describe("CodeText", () => {
  it("troca crases por código e deixa o resto literal", () => {
    expect(render("Por que `mvn test` *verde* em List<String> custa R$ 5?")).toBe("Por que <code>mvn test</code> *verde* em List&lt;String&gt; custa R$ 5?");
  });

  it("mostra o bloco sem as cercas e com as quebras de linha", () => {
    expect(render("Leia:\n\n```js\nawait a();\n  b();\n```\n\nO que falha?")).toBe("Leia:\n\n<code>await a();\n  b();</code>\n\nO que falha?");
  });

  it("não mexe em crase sem par", () => {
    expect(render("a tecla ` e ```")).toBe("a tecla ` e ```");
  });

  it("dá estilo de bloco só fora da lista", () => {
    const block = (oneLine: boolean) => renderToStaticMarkup(<CodeText oneLine={oneLine}>{"```\na\n```"}</CodeText>);
    expect(block(false)).toContain("block");
    expect(block(true)).toContain("inline");
  });
});
