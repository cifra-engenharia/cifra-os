import type {
  Funcionario,
  VinculoFuncionario,
} from "@/generated/prisma/client";

import { FuncionarioError } from "./funcionarios.errors";
import type {
  FuncionarioDetailRecord,
  FuncionarioListResult,
  FuncionarioReferenceData,
  FuncionarioRepository,
  FuncionarioTransaction,
} from "./funcionarios.repository";
import {
  alterarLotacaoSchema,
  createFuncionarioSchema,
  desligarVinculoSchema,
  FUNCIONARIO_PAGE_SIZE,
  funcionarioListSchema,
  readmitirFuncionarioSchema,
  updatePessoaSchema,
  updateVinculoSchema,
  type FuncionarioListInput,
  type CreateFuncionarioInput,
  type LotacaoInput,
  type VinculoInput,
} from "./funcionarios.schemas";

type WriteContext = { usuarioId: string; requestId: string };
type Clock = () => Date;

export type FuncionarioCreationResult = {
  pessoa: Funcionario;
  vinculo: VinculoFuncionario;
  pessoaReutilizada: boolean;
};

export class FuncionarioService {
  constructor(
    private readonly repository: FuncionarioRepository,
    private readonly clock: Clock = () => new Date(),
  ) {}

  async list(input: unknown): Promise<
    FuncionarioListResult & {
      pagina: number;
      pageSize: number;
      totalPages: number;
      filters: FuncionarioListInput;
    }
  > {
    const filters = funcionarioListSchema.parse(input);
    const result = await this.repository.list({
      ...filters,
      pageSize: FUNCIONARIO_PAGE_SIZE,
    });
    const totalPages = Math.max(
      1,
      Math.ceil(result.total / FUNCIONARIO_PAGE_SIZE),
    );
    if (filters.pagina > totalPages && result.total > 0) {
      return this.list({ ...filters, pagina: totalPages });
    }
    return {
      ...result,
      pagina: filters.pagina,
      pageSize: FUNCIONARIO_PAGE_SIZE,
      totalPages,
      filters,
    };
  }

  async detail(id: string): Promise<FuncionarioDetailRecord> {
    const employee = await this.repository.detail(id);
    if (!employee) throw new FuncionarioError("FUNCIONARIO_NAO_ENCONTRADO");
    return employee;
  }

  references(): Promise<FuncionarioReferenceData> {
    return this.repository.references();
  }

  async create(
    input: unknown,
    context: WriteContext,
  ): Promise<FuncionarioCreationResult> {
    const data = createFuncionarioSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([
        `funcionario:cpf:${data.cpf}`,
        `vinculo:codigo:${data.codigo}`,
      ]);
      if (await transaction.findVinculoByCode(data.codigo)) {
        throw new FuncionarioError("CODIGO_DUPLICADO");
      }

      let pessoa = await transaction.findPessoaByCpf(data.cpf);
      const pessoaReutilizada = Boolean(pessoa);
      if (pessoa && (await transaction.findActiveVinculo(pessoa.id))) {
        throw new FuncionarioError("VINCULO_ATIVO_EXISTENTE");
      }

      if (!pessoa) {
        pessoa = await transaction.createPessoa(personData(data));
        await transaction.createAudit({
          entity: "FUNCIONARIO",
          entityId: pessoa.id,
          action: "CRIACAO",
          usuarioId: context.usuarioId,
          requestId: context.requestId,
          version: pessoa.versao,
          next: { cadastro: "CRIADO" },
          changedFields: Object.keys(personData(data)),
        });
      }

      const vinculo = await createLinkWithMovement(
        transaction,
        pessoa.id,
        data,
        { cargoId: data.cargoId, contratoId: data.contratoId },
        this.clock(),
      );
      await auditLink(transaction, vinculo, "ADMISSAO", context);
      return { pessoa, vinculo, pessoaReutilizada };
    });
  }

  async updatePessoa(
    input: unknown,
    context: WriteContext,
  ): Promise<Funcionario> {
    const data = updatePessoaSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([
        `funcionario:id:${data.id}`,
        `funcionario:cpf:${data.cpf}`,
      ]);
      const current = await transaction.findPessoaById(data.id);
      if (!current) throw new FuncionarioError("FUNCIONARIO_NAO_ENCONTRADO");
      const owner = await transaction.findPessoaByCpf(data.cpf);
      if (owner && owner.id !== current.id)
        throw new FuncionarioError("CPF_JA_CADASTRADO");

      const changedFields = personChangedFields(current, data);
      if (changedFields.length === 0) return current;
      const updated = await transaction.updatePessoa(data);
      if (!updated) throw new FuncionarioError("CONFLITO_VERSAO");
      await transaction.createAudit({
        entity: "FUNCIONARIO",
        entityId: updated.id,
        action: "ATUALIZACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: updated.versao,
        previous: { versao: current.versao },
        next: { versao: updated.versao },
        changedFields,
      });
      return updated;
    });
  }

  async updateVinculo(
    input: unknown,
    context: WriteContext,
  ): Promise<VinculoFuncionario> {
    const data = updateVinculoSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([`vinculo:id:${data.id}`]);
      const current = await transaction.findVinculoById(data.id);
      if (!current) throw new FuncionarioError("VINCULO_NAO_ENCONTRADO");
      validateAdmissionTermination(data.dataAdmissao, current.dataDesligamento);
      const changedFields = linkChangedFields(current, data);
      if (changedFields.length === 0) return current;
      const updated = await transaction.updateVinculo(data);
      if (!updated) throw new FuncionarioError("CONFLITO_VERSAO");
      await transaction.createAudit({
        entity: "VINCULO_FUNCIONARIO",
        entityId: updated.id,
        action: "ATUALIZACAO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: updated.versao,
        previous: { versao: current.versao, setorId: current.setorId },
        next: { versao: updated.versao, setorId: updated.setorId },
        changedFields,
      });
      return updated;
    });
  }

  async desligar(
    input: unknown,
    context: WriteContext,
  ): Promise<VinculoFuncionario> {
    const data = desligarVinculoSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([`vinculo:id:${data.id}`]);
      const current = await transaction.findVinculoById(data.id);
      if (!current) throw new FuncionarioError("VINCULO_NAO_ENCONTRADO");
      if (current.dataDesligamento)
        throw new FuncionarioError("VINCULO_JA_DESLIGADO");
      validateAdmissionTermination(current.dataAdmissao, data.dataDesligamento);
      const updated = await transaction.desligarVinculo(data);
      if (!updated) throw new FuncionarioError("CONFLITO_VERSAO");
      await transaction.closeCurrentMovement(updated.id, this.clock());
      await transaction.createAudit({
        entity: "VINCULO_FUNCIONARIO",
        entityId: updated.id,
        action: "DESLIGAMENTO",
        usuarioId: context.usuarioId,
        requestId: context.requestId,
        version: updated.versao,
        previous: { situacao: "ATIVO" },
        next: { situacao: "DESLIGADO" },
        changedFields: ["dataDesligamento"],
      });
      return updated;
    });
  }

  async readmitir(
    input: unknown,
    context: WriteContext,
  ): Promise<VinculoFuncionario> {
    const data = readmitirFuncionarioSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([
        `funcionario:id:${data.funcionarioId}`,
        `vinculo:codigo:${data.codigo}`,
      ]);
      const pessoa = await transaction.findPessoaById(data.funcionarioId);
      if (!pessoa) throw new FuncionarioError("FUNCIONARIO_NAO_ENCONTRADO");
      if (await transaction.findActiveVinculo(pessoa.id))
        throw new FuncionarioError("VINCULO_ATIVO_EXISTENTE");
      if (await transaction.findVinculoByCode(data.codigo))
        throw new FuncionarioError("CODIGO_DUPLICADO");
      const vinculo = await createLinkWithMovement(
        transaction,
        pessoa.id,
        data,
        { cargoId: data.cargoId, contratoId: data.contratoId },
        this.clock(),
      );
      await auditLink(transaction, vinculo, "READMISSAO", context);
      return vinculo;
    });
  }

  async alterarLotacao(input: unknown, context: WriteContext) {
    const data = alterarLotacaoSchema.parse(input);
    return this.repository.withTransaction(async (transaction) => {
      await transaction.acquireLocks([`vinculo:id:${data.vinculoId}`]);
      const vinculo = await transaction.findVinculoById(data.vinculoId);
      if (!vinculo) throw new FuncionarioError("VINCULO_NAO_ENCONTRADO");
      if (vinculo.dataDesligamento)
        throw new FuncionarioError("FUNCIONARIO_SEM_VINCULO_ATIVO");
      await validateReferences(transaction, data);
      const current = await transaction.findCurrentMovement(vinculo.id);
      if (!current)
        throw new FuncionarioError("MOVIMENTACAO_ATUAL_INEXISTENTE");
      if (
        current.cargoId === data.cargoId &&
        current.contratoId === data.contratoId
      )
        return current;

      const now = this.clock();
      if ((await transaction.closeCurrentMovement(vinculo.id, now)) !== 1) {
        throw new FuncionarioError("MOVIMENTACAO_ATUAL_INEXISTENTE");
      }
      const movement = await transaction.createMovement({
        ...data,
        inicioEm: now,
      });
      if (current.cargoId !== data.cargoId) {
        await auditMovement(
          transaction,
          vinculo,
          "ALTERACAO_CARGO",
          "cargoId",
          context,
        );
      }
      if (current.contratoId !== data.contratoId) {
        await auditMovement(
          transaction,
          vinculo,
          "ALTERACAO_CENTRO_CUSTO",
          "contratoId",
          context,
        );
      }
      return movement;
    });
  }
}

async function createLinkWithMovement(
  transaction: FuncionarioTransaction,
  funcionarioId: string,
  vinculo: VinculoInput,
  lotacao: LotacaoInput,
  now: Date,
) {
  await validateReferences(transaction, lotacao);
  const created = await transaction.createVinculo({
    funcionarioId,
    codigo: vinculo.codigo,
    setorId: vinculo.setorId,
    dataAdmissao: vinculo.dataAdmissao,
    prazoExperienciaDias: vinculo.prazoExperienciaDias,
    fimPrazoExperiencia: vinculo.fimPrazoExperiencia,
    prorrogacaoDias: vinculo.prorrogacaoDias,
    fimProrrogacao: vinculo.fimProrrogacao,
  });
  await transaction.createMovement({
    ...lotacao,
    vinculoId: created.id,
    inicioEm: now,
  });
  return created;
}

async function validateReferences(
  transaction: FuncionarioTransaction,
  data: LotacaoInput,
) {
  if (data.cargoId && !(await transaction.isCargoActive(data.cargoId))) {
    throw new FuncionarioError("CARGO_INATIVO_OU_INEXISTENTE");
  }
  if (
    data.contratoId &&
    !(await transaction.isContratoActive(data.contratoId))
  ) {
    throw new FuncionarioError("CONTRATO_INATIVO_OU_INEXISTENTE");
  }
}

async function auditLink(
  transaction: FuncionarioTransaction,
  vinculo: VinculoFuncionario,
  action: "ADMISSAO" | "READMISSAO",
  context: WriteContext,
) {
  await transaction.createAudit({
    entity: "VINCULO_FUNCIONARIO",
    entityId: vinculo.id,
    action,
    usuarioId: context.usuarioId,
    requestId: context.requestId,
    version: vinculo.versao,
    next: {
      situacao: "ATIVO",
      ...(vinculo.setorId ? { setorId: vinculo.setorId } : {}),
    },
    changedFields: [
      "codigo",
      "dataAdmissao",
      ...(vinculo.setorId ? ["setorId"] : []),
    ],
  });
}

async function auditMovement(
  transaction: FuncionarioTransaction,
  vinculo: VinculoFuncionario,
  action: "ALTERACAO_CARGO" | "ALTERACAO_CENTRO_CUSTO",
  field: "cargoId" | "contratoId",
  context: WriteContext,
) {
  await transaction.createAudit({
    entity: "MOVIMENTACAO_FUNCIONARIO",
    entityId: vinculo.id,
    action,
    usuarioId: context.usuarioId,
    requestId: context.requestId,
    version: vinculo.versao,
    changedFields: [field],
  });
}

function personData(data: CreateFuncionarioInput) {
  return {
    nome: data.nome,
    cpf: data.cpf,
    logradouro: data.logradouro,
    endereco: data.endereco,
    bairro: data.bairro,
    cidade: data.cidade,
    telefone: data.telefone,
    celular: data.celular,
    cep: data.cep,
    sexo: data.sexo,
    possuiDeficiencia: data.possuiDeficiencia,
    dataNascimento: data.dataNascimento,
  };
}

function personChangedFields(
  current: Funcionario,
  next: ReturnType<typeof personData>,
) {
  return (
    Object.keys(next) as Array<keyof ReturnType<typeof personData>>
  ).filter((field) => {
    const before = current[field];
    const after = next[field];
    return before instanceof Date && after instanceof Date
      ? before.getTime() !== after.getTime()
      : before !== after;
  });
}

function linkChangedFields(
  current: VinculoFuncionario,
  next: Omit<VinculoInput, "codigo">,
) {
  return (Object.keys(next) as Array<keyof typeof next>).filter((field) => {
    const before = current[field];
    const after = next[field];
    return before instanceof Date && after instanceof Date
      ? before.getTime() !== after.getTime()
      : before !== after;
  });
}

function validateAdmissionTermination(
  admission: Date,
  termination: Date | null,
) {
  if (termination && termination < admission) {
    throw new FuncionarioError("DATAS_INCOERENTES");
  }
}
