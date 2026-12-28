import type {
  CodigoFalhaCadastroPendente,
  ResultadoTentativaCadastroPublico,
  StatusCadastroPendente,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";
import type { InitialApplicationSession } from "@/modules/auth/session/session-policy.repository";
import type { UfLotacao } from "@/core/lotacao/estados";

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
  email: string;
  nome?: string;
  ufLotacao?: UfLotacao;
  requestId: string;
};

export type ReservaReenvioSnapshot = {
  expiraEm: Date;
  reenviosNaJanela: number;
  janelaReenviosIniciadaEm: Date | null;
  ultimoReenvioEm: Date | null;
};

export type GerenciarPendenciaOutput =
  | { acao: "SEM_ALTERACAO" }
  | {
      cadastroPendenteId: string;
      versao: number;
      acao: "CRIAR_USUARIO_AUTH";
    }
  | {
      cadastroPendenteId: string;
      versao: number;
      acao: "REENVIAR_CONFIRMAR_EMAIL";
      cadastroPorEmail: boolean;
      reservaAnterior: ReservaReenvioSnapshot;
    };

export type CompensarReenvioInput = {
  cadastroPendenteId: string;
  versao: number;
  reservaAnterior: ReservaReenvioSnapshot;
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
  ufLotacao: string | null;
  nome: string | null;
  funcionarioId: string | null;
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

export type OrquestrarCadastroPublicoInput = {
  email: string;
  nome?: string;
  senha: string;
  ufLotacao?: UfLotacao;
  requestId: string;
};

export type OrquestrarCadastroPublicoOutput = {
  status: "AGUARDANDO_CONFIRMACAO_EMAIL";
  cadastroCriadoId?: string;
};

export type ConfirmarCadastroPendenteInput = {
  cadastroPendenteId?: string;
  authUserId: string;
  funcionarioId: string | null;
  email: string;
  requestId: string;
};

export type ConfirmarCadastroPendenteOutput = {
  cadastroPendenteId: string;
  status: "CONFIRMADO";
  reutilizada: boolean;
};

export type BootstrapUsuarioLocalInput = ConfirmarCadastroPendenteInput & {
  vinculoAdministrado?: true;
  sessaoConfirmada?: InitialApplicationSession;
};

export type BootstrapUsuarioLocalOutput = {
  usuarioId: string;
  status: StatusUsuario;
  criado: boolean;
};

export type UsuarioLocalRecord = {
  id: string;
  authUserId: string;
  funcionarioId: string | null;
  email: string;
  tipoUsuario: TipoUsuario;
  status: StatusUsuario;
  versao: number;
};
