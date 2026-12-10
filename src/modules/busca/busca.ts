export const BUSCA_MIN = 2;
export const BUSCA_MAX = 100;
export const BUSCA_LIMITE = 5;

export type ResultadoBusca = {
  titulo: string;
  contexto?: string;
  href: string;
};

export type ResultadosBusca = {
  contratos: ResultadoBusca[];
  portais: ResultadoBusca[];
};
