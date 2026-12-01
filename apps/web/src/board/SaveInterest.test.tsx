import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SaveInterest } from "./SaveInterest.tsx";

describe("SaveInterest", () => {
  it("começa fechado, com o botão e a dica da tecla G", () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <SaveInterest />
      </QueryClientProvider>,
    );
    expect(html).toContain("Guardar link");
    expect(html).toContain("<kbd");
    expect(html).not.toContain("Link ou assunto");
  });
});
