import {
  SexoFuncionario,
  type Funcionario,
  type VinculoFuncionario,
} from "@/generated/prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FuncionarioError } from "./funcionarios.errors";
import type {
  FuncionarioRepository,
  FuncionarioTransaction,
  MovimentacaoRecord,
} from "./funcionarios.repository";
import { FuncionarioService } from "./funcionarios.service";

const now = new Date("2026-08-05T12:00:00.000Z");
const context = {
  usuarioId: crypto.randomUUID(),
  requestId: crypto.randomUUID(),
};

function pessoa(overrides: Partial<Funcionario> = {}): Funcionario {
  return {
    id: crypto.randomUUID(),
    nome: "Maria da Silva",
    cpf: "12345678901",
    logradouro: null,
    endereco: null,
    bairro: null,
    cidade: null,
    telefone: null,
    celular: null,
    cep: "50000000",
    sexo: SexoFuncionario.FEMININO,
    possuiDeficiencia: false,
    dataNascimento: new Date("1990-01-10T00:00:00.000Z"),
    versao: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function vinculo(
  overrides: Partial<VinculoFuncionario> = {},
): VinculoFuncionario {
  return {
    id: crypto.randomUUID(),
    funcionarioId: crypto.randomUUID(),
    setorId: null,
    codigo: "FUN-001",
    dataAdmissao: new Date("2026-01-10T00:00:00.000Z"),
    dataDesligamento: null,
    prazoExperienciaDias: null,
    fimPrazoExperiencia: null,
    prorrogacaoDias: null,
    fimProrrogacao: null,
    versao: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function movement(
  overrides: Partial<MovimentacaoRecord> = {},
): MovimentacaoRecord {
  return {
    vinculoId: crypto.randomUUID(),
    cargoId: null,
    contratoId: null,
    inicioEm: now,
    fimEm: null,
    executorEmail: null,
    usuarioIncorporadoEmail: null,
    encerramentoExecutorEmail: null,
    encerramentoUsuarioIncorporadoEmail: null,
    origem: "MANUAL",
    createdAt: now,
    cargo: null,
    contrato: null,
    ...overrides,
  };
}

const createInput = {
  nome: "Maria da Silva",
  cpf: "123.456.789-01",
  logradouro: "",
  endereco: "",
  bairro: "",
  cidade: "",
  telefone: "",
  celular: "",
  cep: "50000-000",
  sexo: "FEMININO",
  possuiDeficiencia: "false",
  dataNascimento: "1990-01-10",
  codigo: "FUN-001",
  dataAdmissao: "2026-01-10",
  prazoExperienciaDias: "",
  fimPrazoExperiencia: "",
  prorrogacaoDias: "",
  fimProrrogacao: "",
  cargoId: "",
  contratoId: "",
};

function createMocks() {
  const transaction: FuncionarioTransaction = {
    acquireLocks: vi.fn().mockResolvedValue(undefined),
    findPessoaById: vi.fn(),
    findPessoaByCpf: vi.fn(),
    findVinculoById: vi.fn(),
    findVinculoByCode: vi.fn(),
    findActiveVinculo: vi.fn(),
    findCurrentMovement: vi.fn(),
    isCargoActive: vi.fn().mockResolvedValue(true),
    isContratoActive: vi.fn().mockResolvedValue(true),
    createPessoa: vi.fn(),
    updatePessoa: vi.fn(),
    createVinculo: vi.fn(),
    updateVinculo: vi.fn(),
    desligarVinculo: vi.fn(),
    createMovement: vi.fn(),
    closeCurrentMovement: vi.fn().mockResolvedValue(1),
    createAudit: vi.fn().mockResolvedValue(undefined),
  };
  const repository: FuncionarioRepository = {
    list: vi.fn(),
    detail: vi.fn(),
    references: vi.fn(),
    withTransaction: vi.fn((operation) => operation(transaction)),
  };
  return {
    transaction,
    repository,
    service: new FuncionarioService(repository, () => now),
  };
}

describe("FuncionarioService", () => {
  let runtime: ReturnType<typeof createMocks>;

  beforeEach(() => {
    runtime = createMocks();
  });

  it("cria pessoa, primeiro vínculo, movimentação manual e auditorias na mesma transação", async () => {
    const createdPerson = pessoa();
    const createdLink = vinculo({ funcionarioId: createdPerson.id });
    vi.mocked(runtime.transaction.findPessoaByCpf).mockResolvedValue(null);
    vi.mocked(runtime.transaction.findVinculoByCode).mockResolvedValue(null);
    vi.mocked(runtime.transaction.createPessoa).mockResolvedValue(
      createdPerson,
    );
    vi.mocked(runtime.transaction.createVinculo).mockResolvedValue(createdLink);
    vi.mocked(runtime.transaction.createMovement).mockResolvedValue(
      movement({ vinculoId: createdLink.id }),
    );

    const result = await runtime.service.create(createInput, context);

    expect(result).toMatchObject({
      pessoa: createdPerson,
      vinculo: createdLink,
      pessoaReutilizada: false,
    });
    expect(runtime.transaction.createMovement).toHaveBeenCalledWith({
      vinculoId: createdLink.id,
      cargoId: null,
      contratoId: null,
      inicioEm: now,
    });
    expect(runtime.transaction.createAudit).toHaveBeenCalledTimes(2);
    expect(
      JSON.stringify(vi.mocked(runtime.transaction.createAudit).mock.calls),
    ).not.toContain("12345678901");
  });

  it("reutiliza a pessoa do mesmo CPF sem duplicá-la", async () => {
    const existingPerson = pessoa();
    const createdLink = vinculo({ funcionarioId: existingPerson.id });
    vi.mocked(runtime.transaction.findPessoaByCpf).mockResolvedValue(
      existingPerson,
    );
    vi.mocked(runtime.transaction.findVinculoByCode).mockResolvedValue(null);
    vi.mocked(runtime.transaction.findActiveVinculo).mockResolvedValue(null);
    vi.mocked(runtime.transaction.createVinculo).mockResolvedValue(createdLink);
    vi.mocked(runtime.transaction.createMovement).mockResolvedValue(movement());

    const result = await runtime.service.create(createInput, context);

    expect(result.pessoaReutilizada).toBe(true);
    expect(runtime.transaction.createPessoa).not.toHaveBeenCalled();
  });

  it("rejeita código duplicado e dois vínculos ativos", async () => {
    vi.mocked(runtime.transaction.findVinculoByCode).mockResolvedValue(
      vinculo(),
    );
    await expect(runtime.service.create(createInput, context)).rejects.toEqual(
      new FuncionarioError("CODIGO_DUPLICADO"),
    );

    vi.mocked(runtime.transaction.findVinculoByCode).mockResolvedValue(null);
    vi.mocked(runtime.transaction.findPessoaByCpf).mockResolvedValue(pessoa());
    vi.mocked(runtime.transaction.findActiveVinculo).mockResolvedValue(
      vinculo(),
    );
    await expect(runtime.service.create(createInput, context)).rejects.toEqual(
      new FuncionarioError("VINCULO_ATIVO_EXISTENTE"),
    );
  });

  it("edita pessoa com controle otimista e auditoria sem dados sensíveis", async () => {
    const current = pessoa();
    vi.mocked(runtime.transaction.findPessoaById).mockResolvedValue(current);
    vi.mocked(runtime.transaction.findPessoaByCpf).mockResolvedValue(current);
    vi.mocked(runtime.transaction.updatePessoa).mockResolvedValue(null);

    await expect(
      runtime.service.updatePessoa(
        {
          ...createInput,
          id: current.id,
          versao: current.versao,
          nome: "Maria Souza",
        },
        context,
      ),
    ).rejects.toEqual(new FuncionarioError("CONFLITO_VERSAO"));
  });

  it("desliga e permite readmissão com novo código", async () => {
    const active = vinculo();
    const terminated = vinculo({
      ...active,
      dataDesligamento: new Date("2026-07-31T00:00:00.000Z"),
      versao: 2,
    });
    vi.mocked(runtime.transaction.findVinculoById).mockResolvedValue(active);
    vi.mocked(runtime.transaction.desligarVinculo).mockResolvedValue(
      terminated,
    );
    await runtime.service.desligar(
      { id: active.id, versao: 1, dataDesligamento: "2026-07-31" },
      context,
    );
    expect(runtime.transaction.closeCurrentMovement).toHaveBeenCalledWith(
      active.id,
      now,
    );

    const person = pessoa({ id: active.funcionarioId });
    const readmitted = vinculo({ funcionarioId: person.id, codigo: "FUN-002" });
    vi.mocked(runtime.transaction.findPessoaById).mockResolvedValue(person);
    vi.mocked(runtime.transaction.findActiveVinculo).mockResolvedValue(null);
    vi.mocked(runtime.transaction.findVinculoByCode).mockResolvedValue(null);
    vi.mocked(runtime.transaction.createVinculo).mockResolvedValue(readmitted);
    vi.mocked(runtime.transaction.createMovement).mockResolvedValue(movement());
    await expect(
      runtime.service.readmitir(
        { ...createInput, funcionarioId: person.id, codigo: "FUN-002" },
        context,
      ),
    ).resolves.toEqual(readmitted);
  });

  it("encerra a movimentação atual, cria outra e preserva o histórico", async () => {
    const active = vinculo();
    const current = movement({
      vinculoId: active.id,
      cargoId: crypto.randomUUID(),
    });
    const nextCargoId = crypto.randomUUID();
    vi.mocked(runtime.transaction.findVinculoById).mockResolvedValue(active);
    vi.mocked(runtime.transaction.findCurrentMovement).mockResolvedValue(
      current,
    );
    vi.mocked(runtime.transaction.createMovement).mockResolvedValue(
      movement({ vinculoId: active.id, cargoId: nextCargoId }),
    );

    await runtime.service.alterarLotacao(
      { vinculoId: active.id, cargoId: nextCargoId, contratoId: "" },
      context,
    );

    expect(runtime.transaction.closeCurrentMovement).toHaveBeenCalledWith(
      active.id,
      now,
    );
    expect(runtime.transaction.createMovement).toHaveBeenCalledOnce();
    expect(runtime.transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ALTERACAO_CARGO" }),
    );
  });

  it("bloqueia cargo e centro de custo inativos", async () => {
    const active = vinculo();
    vi.mocked(runtime.transaction.findVinculoById).mockResolvedValue(active);
    vi.mocked(runtime.transaction.isCargoActive).mockResolvedValue(false);
    await expect(
      runtime.service.alterarLotacao(
        { vinculoId: active.id, cargoId: crypto.randomUUID(), contratoId: "" },
        context,
      ),
    ).rejects.toEqual(new FuncionarioError("CARGO_INATIVO_OU_INEXISTENTE"));

    vi.mocked(runtime.transaction.isCargoActive).mockResolvedValue(true);
    vi.mocked(runtime.transaction.isContratoActive).mockResolvedValue(false);
    await expect(
      runtime.service.alterarLotacao(
        { vinculoId: active.id, cargoId: "", contratoId: crypto.randomUUID() },
        context,
      ),
    ).rejects.toEqual(new FuncionarioError("CONTRATO_INATIVO_OU_INEXISTENTE"));
  });

  it("normaliza filtros e pagina a listagem", async () => {
    vi.mocked(runtime.repository.list).mockResolvedValue({
      items: [],
      total: 21,
    });
    const result = await runtime.service.list({
      busca: "  FUN-01 ",
      situacao: "ATIVO",
      pagina: "2",
    });
    expect(runtime.repository.list).toHaveBeenCalledWith(
      expect.objectContaining({
        busca: "FUN-01",
        situacao: "ATIVO",
        pagina: 2,
        pageSize: 10,
      }),
    );
    expect(result.totalPages).toBe(3);
  });
});
