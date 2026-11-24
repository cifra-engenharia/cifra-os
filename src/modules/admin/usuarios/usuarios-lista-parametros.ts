const chaves = [
  "busca",
  "status",
  "tipo",
  "perfilId",
  "funcionarioId",
  "pagina",
] as const;
type Parametros = Partial<
  Record<(typeof chaves)[number], string | string[] | number | null>
>;
export function parametrosListaUsuarios(filtros: Parametros) {
  const parametros = new URLSearchParams();
  for (const chave of chaves) {
    const valor = filtros[chave];
    if (
      typeof valor === "number" ||
      (typeof valor === "string" &&
        valor &&
        ((chave !== "status" && chave !== "tipo") || valor !== "TODOS"))
    ) {
      parametros.set(chave, String(valor));
    }
  }
  return parametros;
}
