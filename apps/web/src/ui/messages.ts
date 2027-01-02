const pt = {
  retry: "Tentar de novo",
  backToToday: "Voltar a Agora",
  // Notas de rodapé: o título escondido e o link de volta são lidos pelo leitor de tela.
  footnotes: "Notas",
  backToReference: (reference: number) => `Voltar à referência ${reference}`,
  image: (alt: string | undefined) => (alt ? `Imagem: ${alt}` : "Imagem"),
  // Link `http://` dentro do app desktop, que só abre `https://`.
  blockedLink: "não abre no app",
  copyAddress: "Copiar endereço",
  addressCopied: "Copiado",
  addressCopyFailed: "Não deu para copiar. Selecione o endereço.",
};

const en: typeof pt = {
  retry: "Try again",
  backToToday: "Back to Now",
  footnotes: "Notes",
  backToReference: (reference) => `Back to reference ${reference}`,
  image: (alt) => (alt ? `Image: ${alt}` : "Image"),
  blockedLink: "won't open in the app",
  copyAddress: "Copy address",
  addressCopied: "Copied",
  addressCopyFailed: "Couldn't copy. Select the address.",
};

export const uiMessages = { pt, en };
