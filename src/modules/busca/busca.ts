import type { PortalCartao } from "@/modules/gti/catalogo-portais.repository";

export const BUSCA_MIN = 2;
export const BUSCA_MAX = 100;
export const BUSCA_LIMITE = 5;

export type ResultadoBusca = {
  titulo: string;
  contexto?: string;
  href: string;
  miniatura?: { endereco: string | null; tipo: PortalCartao["tipo"] };
};

export type ResultadosBusca = {
  contratos: ResultadoBusca[];
  portais: ResultadoBusca[];
};
