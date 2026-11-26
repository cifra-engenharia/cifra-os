export function enderecoWeb(texto: string | null) {
  if (!texto) return null;

  try {
    const url = new URL(texto);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}
