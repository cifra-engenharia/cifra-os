export const limiteMiB = 10;
export const limiteBytes = limiteMiB * 1024 * 1024;
export type Acao =
  | "Admissão"
  | "Readmissão"
  | "Atualização"
  | "Desligamento"
  | "Sem alteração"
  | "Erro";
export interface Linha {
  numero: number;
  nome: string;
  codigo: string;
  acao: Acao;
  mensagem: string;
  celula?: { campo: string; valor: string };
}
export interface Relatorio {
  linhas: Linha[];
  token?: string;
  lote?: string;
}
export class ErroImportacao extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export type Registro = {
  numero: number;
  valores: string[];
  originais?: Record<number, string>;
};
export const colunas =
  "Código;Nome;Logradouro;Endereço;Bairro;Cidade;Telefone;Celular;CEP;Sexo;Deficiência;Data de nascimento;Data de admissão;Data de desligamento;Prazo de experiência;Fim do prazo de experiência;Prorrogação;Fim da prorrogação;CPF;Cargo atual".split(
    ";",
  );
export function chave(s: string) {
  return s.trim().normalize("NFC").replace(/\s+/g, " ").toLowerCase();
}
