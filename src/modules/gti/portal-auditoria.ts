// Mascare trechos com separadores de endereço, inclusive URLs abreviadas.
export function nomeNoHistorico(nome: string) {
  return nome.replace(/\S*[@.:/\\%?#]\S*/gu, "[oculto]");
}

export const camposReservadosItem = [
  "descricao",
  "horario",
  "urlAcesso",
  "urlBase",
  "nome",
] as const;
