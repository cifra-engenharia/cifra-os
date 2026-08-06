import { requirePermissionContext } from "@/modules/auth/authorization/authorization.server";
import { FuncionariosPageContent } from "@/modules/rh/funcionarios/components/funcionarios-page-content";
import { FUNCIONARIO_PERMISSIONS } from "@/modules/rh/funcionarios/funcionarios.permissions";
import { createFuncionarioRuntime } from "@/modules/rh/funcionarios/runtime";
import {
  calculateAge,
  formatDateInput,
} from "@/modules/rh/funcionarios/funcionarios.schemas";

type FuncionariosPageProps = {
  searchParams: Promise<{
    busca?: string;
    situacao?: string;
    cargoId?: string;
    contratoId?: string;
    pagina?: string;
  }>;
};

export default async function FuncionariosPage({
  searchParams,
}: FuncionariosPageProps) {
  const { user, permissions } = await requirePermissionContext(
    FUNCIONARIO_PERMISSIONS.visualizar,
  );
  const runtime = createFuncionarioRuntime();
  const [result, references] = await Promise.all([
    runtime.funcionarios.list(await searchParams),
    runtime.funcionarios.references(),
  ]);
  const isAdmin = user.tipoUsuario === "ADMIN";
  const can = (permission: string) => isAdmin || permissions.has(permission);

  return (
    <FuncionariosPageContent
      items={result.items.map((employee) => ({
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
          dataAdmissao: formatDateInput(link.dataAdmissao),
          dataDesligamento: formatDateInput(link.dataDesligamento) || null,
          prazoExperienciaDias: link.prazoExperienciaDias,
          fimPrazoExperiencia:
            formatDateInput(link.fimPrazoExperiencia) || null,
          prorrogacaoDias: link.prorrogacaoDias,
          fimProrrogacao: formatDateInput(link.fimProrrogacao) || null,
          versao: link.versao,
          movimentacoes: link.movimentacoes.map((movement) => ({
            inicioEm: movement.inicioEm.toISOString(),
            fimEm: movement.fimEm?.toISOString() ?? null,
            origem: movement.origem,
            cargo: movement.cargo
              ? { id: movement.cargo.id, nome: movement.cargo.nome }
              : null,
            contrato: movement.contrato
              ? {
                  id: movement.contrato.id,
                  codigo: movement.contrato.codigo,
                  nome: movement.contrato.contrato,
                }
              : null,
          })),
        })),
      }))}
      references={{
        cargos: references.cargos,
        contratos: references.contratos.map((contract) => ({
          id: contract.id,
          codigo: contract.codigo,
          nome: contract.contrato,
        })),
      }}
      total={result.total}
      pagina={result.pagina}
      totalPages={result.totalPages}
      filters={result.filters}
      capabilities={{
        criar: can(FUNCIONARIO_PERMISSIONS.criar),
        editar: can(FUNCIONARIO_PERMISSIONS.editar),
        desligar: can(FUNCIONARIO_PERMISSIONS.desligar),
        readmitir: can(FUNCIONARIO_PERMISSIONS.readmitir),
      }}
    />
  );
}
