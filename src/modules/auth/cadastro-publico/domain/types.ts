import type {
  CodigoFalhaCadastroPendente,
  ResultadoTentativaCadastroPublico,
  StatusCadastroPendente,
} from "@/generated/prisma/client";

export type RateLimitInput = {
  requestId: string;
  ip: string;
  cpf: string;
};

export type RateLimitOutput = {
  requestId: string;
  resultado: ResultadoTentativaCadastroPublico;
  reutilizada: boolean;
  cpfNormalizado: string;
};

export type ConsultaFuncionarioInput = RateLimitInput;

export type ConsultaFuncionarioOutput =
  | {
      status: "ELEGIVEL";
      funcionarioId: string;
      nomeMascarado: string;
    }
  | {
      status: "BLOQUEADO";
      resultado: ResultadoTentativaCadastroPublico;
    }
  | {
      status: "NAO_ELEGIVEL";
    };

export type GerenciarPendenciaInput = {
  funcionarioId: string;
  email: string;
  requestId: string;
};

export type GerenciarPendenciaOutput = {
  cadastroPendenteId: string;
  versao: number;
  acao: "CRIAR_USUARIO_AUTH" | "REENVIAR_CONFIRMAR_EMAIL";
};

export type VincularAuthUserInput = {
  cadastroPendenteId: string;
  authUserId: string;
  versao: number;
};

export type TransicionarCadastroInput = {
  cadastroPendenteId: string;
  requestId: string;
  versao: number;
};

export type FalharCadastroInput = TransicionarCadastroInput & {
  codigoFalha: CodigoFalhaCadastroPendente;
};

export type CadastroPendenteRecord = {
  id: string;
  funcionarioId: string;
  authUserId: string | null;
  email: string;
  status: StatusCadastroPendente;
  expiraEm: Date;
  reenviosNaJanela: number;
  janelaReenviosIniciadaEm: Date | null;
  ultimoReenvioEm: Date | null;
  confirmadoEm: Date | null;
  expiradoEm: Date | null;
  falhaEm: Date | null;
  codigoFalha: CodigoFalhaCadastroPendente | null;
  versao: number;
  createdAt: Date;
  updatedAt: Date;
};
