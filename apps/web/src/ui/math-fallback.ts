// Só a parte da árvore HTML (hast) que este passo lê; o pacote de tipos "hast" não é dependência direta do app.
type Text = { type: "text"; value: string };
type Element = {
  type: "element";
  tagName: string;
  properties: Record<string, unknown>;
  children: ElementContent[];
};
type Other = { type: "comment" | "doctype" | "raw"; value?: string };
type ElementContent = Element | Text | Other;
type RootContent = ElementContent;
type Root = { type: "root"; children: RootContent[] };

// Cor que só o KaTeX usa para marcar erro. Com ela o passo abaixo acha a fórmula que ele não entendeu.
export const MATH_ERROR_COLOR = "#fe0102";

const classes = (node: Element) => (Array.isArray(node.properties.className) ? node.properties.className.map(String) : []);

function hasError(node: ElementContent): boolean {
  if (node.type !== "element") return false;
  if (classes(node).includes("katex-error")) return true;
  if (String(node.properties.mathColor ?? node.properties.mathcolor ?? "").toLowerCase() === MATH_ERROR_COLOR) return true;
  return node.children.some(hasError);
}

function textOf(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return "";
  return node.children.map(textOf).join("");
}

// O texto original: a anotação TeX que o KaTeX guarda na fórmula, ou o próprio texto do erro.
function source(node: Element): string {
  let found: string | null = null;
  const walk = (n: ElementContent) => {
    if (found !== null || n.type !== "element") return;
    if (n.tagName === "annotation") found = textOf(n);
    else n.children.forEach(walk);
  };
  walk(node);
  return found ?? textOf(node);
}

// Depois do rehype-katex: fórmula que ele não entendeu (sintaxe quebrada ou comando desconhecido, como \href com
// trust desligado) volta ao texto original como código, sem a cor de erro. Em bloco fica pre > code, como estava:
// o erro vem sem a marca de bloco, então vale onde ele está (fora de parágrafo é bloco).
// Fora: li e células de tabela, que levam texto da frase direto dentro.
const blockParents = new Set(["blockquote", "div", "section"]);

export function rehypeMathFallback() {
  return (tree: Root) => {
    const visit = (parent: Root | Element) => {
      const parentIsBlock = parent.type === "root" || blockParents.has(parent.tagName);
      parent.children = parent.children.map((child: RootContent): RootContent => {
        if (child.type !== "element") return child;
        const cls = classes(child);
        const isMath = cls.includes("katex") || cls.includes("katex-error");
        if (isMath && hasError(child)) {
          const code: Element = { type: "element", tagName: "code", properties: {}, children: [{ type: "text", value: source(child) }] };
          return parentIsBlock ? { type: "element", tagName: "pre", properties: {}, children: [code] } : code;
        }
        if (!isMath) visit(child);
        return child;
      }) as typeof parent.children;
    };
    visit(tree);
  };
}
