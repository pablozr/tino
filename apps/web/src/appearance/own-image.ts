const maxSide = 2560;

/** Reduz a imagem escolhida ao tamanho de uma tela e a devolve como data URL: ela nunca sai do computador. */
export async function readOwnImage(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  // JPEG não tem transparência: sem esta base, um PNG vazado ficaria com fundo preto.
  context.fillStyle = "#E6E4E1";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.84);
}
