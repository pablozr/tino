const pt = {
  retry: "Tentar de novo",
  backToToday: "Voltar ao Hoje",
  // Notas de rodapé: o título escondido e o link de volta são lidos pelo leitor de tela.
  footnotes: "Notas",
  backToReference: (reference: number) => `Voltar à referência ${reference}`,
  image: (alt: string | undefined) => (alt ? `Imagem: ${alt}` : "Imagem"),
};

const en: typeof pt = {
  retry: "Try again",
  backToToday: "Back to Today",
  footnotes: "Notes",
  backToReference: (reference) => `Back to reference ${reference}`,
  image: (alt) => (alt ? `Image: ${alt}` : "Image"),
};

export const uiMessages = { pt, en };
