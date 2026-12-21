import { contratoLabel } from "@/modules/licitacoes/contratos/contratos.presentation";
import type {
  FuncionarioPresentation,
  FuncionarioReferencePresentation,
} from "./components/funcionarios-page-content";
import type {
  FuncionarioListRecord,
  FuncionarioReferenceData,
} from "./funcionarios.repository";
import { calculateAge, formatDateInput } from "./funcionarios.schemas";

export function presentFuncionario(
  employee: FuncionarioListRecord,
): FuncionarioPresentation {
  return {
    id: employee.id,
    nome: employee.nome,
    cpf: employee.cpf,
    logradouro: employee.logradouro,
    endereco: employee.endereco,
    bairro: employee.bairro,
    cidade: employee.cidade,
    telefone: employee.telefone,
    celular: employee.celular,
    cep: employee.cep,
    sexo: employee.sexo,
    possuiDeficiencia: employee.possuiDeficiencia,
    dataNascimento: formatDateInput(employee.dataNascimento),
    idade: calculateAge(employee.dataNascimento),
    versao: employee.versao,
    vinculos: employee.vinculos.map((link) => ({
      id: link.id,
      codigo: link.codigo,
      setorId: link.setorId,
      dataAdmissao: formatDateInput(link.dataAdmissao),
      dataDesligamento: formatDateInput(link.dataDesligamento) || null,
      prazoExperienciaDias: link.prazoExperienciaDias,
      fimPrazoExperiencia: formatDateInput(link.fimPrazoExperiencia) || null,
      prorrogacaoDias: link.prorrogacaoDias,
      fimProrrogacao: formatDateInput(link.fimProrrogacao) || null,
      versao: link.versao,
      movimentacoes: link.movimentacoes.map((movement) => ({
        ...(movement.usuarioIncorporadoEmail
          ? {
              incorporado: movement.usuarioIncorporadoEmail,
              executor: movement.executorEmail,
            }
          : {}),
        ...(movement.encerramentoUsuarioIncorporadoEmail
          ? {
              encerramentoIncorporado:
                movement.encerramentoUsuarioIncorporadoEmail,
              encerramentoExecutor: movement.encerramentoExecutorEmail,
            }
          : {}),
        inicioEm: movement.inicioEm.toISOString(),
        fimEm: movement.fimEm?.toISOString() ?? null,
        origem: movement.origem,
        cargo: movement.cargo
          ? { id: movement.cargo.id, nome: movement.cargo.nome }
          : null,
        contrato: movement.contrato
          ? {
              id: movement.contrato.id,
              codigo: movement.contrato.codigo ?? "Não informado",
              nome: contratoLabel(movement.contrato),
            }
          : null,
      })),
    })),
  };
}

export function presentFuncionarioReferences(
  references: FuncionarioReferenceData,
): FuncionarioReferencePresentation {
  return {
    cargos: references.cargos,
    setores: references.setores,
    contratos: references.contratos.map((contract) => ({
      id: contract.id,
      codigo: contract.codigo ?? "Não informado",
      nome: contratoLabel(contract),
    })),
  };
}
