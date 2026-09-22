import { describe, expect, it, vi } from "vitest";

import { createConfiguracaoCatalogo } from "./configuracoes.catalog";
import {
  CONFIGURACOES_CATALOGO,
  SEGURANCA_CONFIGURACAO_CHAVES,
} from "./configuracoes.catalog";
import { ConfiguracaoError } from "./configuracoes.errors";
import type {
  ConfiguracaoRecord,
  ConfiguracaoRepository,
  ConfiguracaoTransaction,
} from "./configuracoes.repository";
import { ConfiguracaoService } from "./configuracoes.service";

const definicao = {
  chave: "admin.teste.limite",
  nome: "Limite de teste",
  descricao: "Configuração usada pelos testes.",
  tipo: "INTEGER" as const,
  valorPadrao: 3,
  validacao: { minimo: 1, maximo: 5 },
  modulo: "ADMIN",
  permissao: "admin.configuracoes.editar",
  aplicacao: "IMEDIATA" as const,
};

function setup(current: ConfiguracaoRecord | null = null) {
  const transaction: ConfiguracaoTransaction = {
    acquireLock: vi.fn(),
    findByKey: vi.fn().mockResolvedValue(current),
    create: vi.fn().mockImplementation(async ({ chave, valor }) => ({
      id: "6ff7ee86-137d-440b-a988-57ad05498b5b",
      chave,
      valor,
      versao: 1,
    })),
    update: vi.fn().mockImplementation(async ({ chave, valor }) => ({
      id: current?.id ?? "6ff7ee86-137d-440b-a988-57ad05498b5b",
      chave,
      valor,
      versao: (current?.versao ?? 0) + 1,
    })),
    createAudit: vi.fn(),
  };
  const repository: ConfiguracaoRepository = {
    findManyByKeys: vi.fn().mockResolvedValue(current ? [current] : []),
    withTransaction: vi.fn((operation) => operation(transaction)),
  };
  const catalogo = createConfiguracaoCatalogo([definicao]);
  return {
    transaction,
    repository,
    service: new ConfiguracaoService(catalogo, repository),
  };
}

const context = {
  usuarioId: "285f2468-c104-4af4-bd41-b5b5d11e3207",
  requestId: "df592540-acba-40da-ae41-b44840eb752d",
};

describe("ConfiguracaoService", () => {
  it("exige confirmação para alteração crítica", async () => {
    const critica = createConfiguracaoCatalogo([
      {
        ...definicao,
        alteracaoCritica: {
          confirmacao: "SIMPLES",
          criticidadeAuditoria: "ALTA",
        },
      },
    ]);
    const { repository } = setup();
    const service = new ConfiguracaoService(critica, repository);

    await expect(
      service.update(
        { chave: definicao.chave, valor: 4, versao: null, confirmada: false },
        context,
      ),
    ).rejects.toEqual(
      new ConfiguracaoError("CONFIGURACAO_CONFIRMACAO_OBRIGATORIA"),
    );
    expect(repository.withTransaction).not.toHaveBeenCalled();
  });

  it("registra criticidade alta ao alterar configuração crítica confirmada", async () => {
    const critica = createConfiguracaoCatalogo([
      {
        ...definicao,
        alteracaoCritica: {
          confirmacao: "SIMPLES",
          criticidadeAuditoria: "ALTA",
        },
      },
    ]);
    const { repository, transaction } = setup();
    const service = new ConfiguracaoService(critica, repository);

    await service.update(
      { chave: definicao.chave, valor: 4, versao: null, confirmada: true },
      context,
    );

    expect(transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({ criticidade: "ALTA" }),
    );
  });

  it("rejeita duração máxima menor que o timeout por inatividade", async () => {
    const { repository, transaction } = setup();
    vi.mocked(transaction.findByKey).mockImplementation(async (chave) =>
      chave === SEGURANCA_CONFIGURACAO_CHAVES.sessaoTimeoutInatividadeMinutos
        ? {
            id: "6ff7ee86-137d-440b-a988-57ad05498b5b",
            chave,
            valor: 240,
            versao: 1,
          }
        : null,
    );
    const service = new ConfiguracaoService(CONFIGURACOES_CATALOGO, repository);

    await expect(
      service.update(
        {
          chave: SEGURANCA_CONFIGURACAO_CHAVES.sessaoDuracaoMaximaHoras,
          valor: 1,
          versao: null,
          confirmada: true,
        },
        context,
      ),
    ).rejects.toEqual(new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO"));
    expect(transaction.create).not.toHaveBeenCalled();
  });

  it("usa o valor padrão quando ainda não existe sobrescrita persistida", async () => {
    const { service } = setup();

    await expect(service.get(definicao.chave)).resolves.toMatchObject({
      chave: definicao.chave,
      valorAtual: 3,
      valorPadrao: 3,
      sobrescrita: false,
      versao: null,
    });
  });

  it("cria a primeira sobrescrita e a auditoria na mesma transação", async () => {
    const { service, transaction } = setup();

    await expect(
      service.update(
        { chave: definicao.chave, valor: 4, versao: null },
        context,
      ),
    ).resolves.toMatchObject({ valorAtual: 4, versao: 1 });

    expect(transaction.create).toHaveBeenCalledWith({
      chave: definicao.chave,
      valor: 4,
    });
    expect(transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "CRIACAO",
        previous: { valor: 3 },
        next: { valor: 4 },
        usuarioId: context.usuarioId,
        requestId: context.requestId,
      }),
    );
  });

  it("bloqueia valor inválido antes de abrir transação", async () => {
    const { service, repository } = setup();

    await expect(
      service.update(
        { chave: definicao.chave, valor: 10, versao: null },
        context,
      ),
    ).rejects.toEqual(new ConfiguracaoError("CONFIGURACAO_VALOR_INVALIDO"));
    expect(repository.withTransaction).not.toHaveBeenCalled();
  });

  it("atualiza com concorrência otimista e registra auditoria", async () => {
    const current = {
      id: "6ff7ee86-137d-440b-a988-57ad05498b5b",
      chave: definicao.chave,
      valor: 2,
      versao: 4,
    } satisfies ConfiguracaoRecord;
    const { service, transaction } = setup(current);

    await service.update(
      { chave: definicao.chave, valor: 5, versao: 4 },
      context,
    );

    expect(transaction.update).toHaveBeenCalledWith({
      chave: definicao.chave,
      valor: 5,
      versao: 4,
    });
    expect(transaction.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ATUALIZACAO",
        previous: { valor: 2 },
        next: { valor: 5 },
        version: 5,
      }),
    );
  });

  it("rejeita versão desatualizada", async () => {
    const current = {
      id: "6ff7ee86-137d-440b-a988-57ad05498b5b",
      chave: definicao.chave,
      valor: 2,
      versao: 4,
    } satisfies ConfiguracaoRecord;
    const { service, transaction } = setup(current);

    await expect(
      service.update({ chave: definicao.chave, valor: 5, versao: 3 }, context),
    ).rejects.toEqual(new ConfiguracaoError("CONFIGURACAO_CONFLITO_VERSAO"));
    expect(transaction.update).not.toHaveBeenCalled();
  });
});
