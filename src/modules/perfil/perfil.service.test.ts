import { beforeEach, describe, expect, it, vi } from "vitest";

import { PerfilError } from "./perfil.errors";
import type {
  PerfilRecord,
  PerfilRepository,
  PerfilTransaction,
} from "./perfil.service";
import { PerfilService } from "./perfil.service";

const usuarioId = "11111111-1111-4111-8111-111111111111";
const requestId = "22222222-2222-4222-8222-222222222222";
const email = "maria@cifraengenharia.com.br";

function createRecord(overrides: Partial<PerfilRecord> = {}): PerfilRecord {
  return {
    id: usuarioId,
    authUserId: "33333333-3333-4333-8333-333333333333",
    email,
    nome: "Maria Silva",
    exibirFoto: false,
    funcionarioId: null,
    telefoneFuncional: "(81) 99999-8888",
    tipoUsuario: "REGULAR",
    versao: 1,
    funcionarioNome: null,
    ...overrides,
  };
}

function setup(initialRecord: PerfilRecord | null = createRecord()) {
  let currentRecord = initialRecord ? { ...initialRecord } : null;

  const tx: PerfilTransaction = {
    findById: vi.fn(async () => (currentRecord ? { ...currentRecord } : null)),
    updateProfile: vi.fn(async (id, versao, data) => {
      if (
        !currentRecord ||
        currentRecord.id !== id ||
        currentRecord.versao !== versao
      ) {
        return false;
      }
      currentRecord = {
        ...currentRecord,
        ...data,
        versao: currentRecord.versao + 1,
      };
      return true;
    }),
    audit: vi.fn().mockResolvedValue(undefined),
  };

  const repository: PerfilRepository = {
    findById: vi.fn(async () => (currentRecord ? { ...currentRecord } : null)),
    findResumoById: vi.fn(async () =>
      currentRecord
        ? {
            nome: currentRecord.nome ?? currentRecord.funcionarioNome,
            exibirFoto: currentRecord.exibirFoto,
          }
        : null,
    ),
    withTransaction: vi.fn((operation) => operation(tx)),
  };

  const service = new PerfilService(repository);
  return {
    service,
    repository,
    tx,
    getRecord: () => currentRecord,
  };
}

describe("PerfilService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejeita acesso de conta ADMIN em obter e atualizar", async () => {
    const { service } = setup(createRecord({ tipoUsuario: "ADMIN" }));

    await expect(
      service.obter({ usuarioId, tipoUsuario: "ADMIN", incorporado: false }),
    ).rejects.toMatchObject({ code: "CONTA_ADMIN" });

    await expect(
      service.atualizar(
        { usuarioId, tipoUsuario: "ADMIN", incorporado: false, requestId },
        {
          versao: 1,
          nome: "Admin",
          telefoneFuncional: null,
          fotoCpf: null,
        },
      ),
    ).rejects.toBeInstanceOf(PerfilError);
  });

  it("obtém dados do perfil com fallback de nome do funcionário e flag de senha", async () => {
    const { service } = setup(
      createRecord({
        nome: null,
        funcionarioNome: "Maria do RH",
        exibirFoto: false,
      }),
    );

    await expect(
      service.obter({ usuarioId, tipoUsuario: "REGULAR", incorporado: false }),
    ).resolves.toEqual({
      id: usuarioId,
      nome: "Maria do RH",
      email,
      telefoneFuncional: "(81) 99999-8888",
      exibirFoto: false,
      temVinculo: false,
      versao: 1,
      podeAlterarSenha: true,
    });

    await expect(
      service.obter({ usuarioId, tipoUsuario: "REGULAR", incorporado: true }),
    ).resolves.toMatchObject({
      podeAlterarSenha: false,
    });
  });

  it("grava preferência com vínculo e auditoria", async () => {
    const { service, tx } = setup(createRecord({ funcionarioId: "rh" }));
    const ctx = {
      usuarioId,
      tipoUsuario: "REGULAR" as const,
      incorporado: true,
      requestId,
    };
    const data = {
      nome: "Ana",
      versao: 1,
      telefoneFuncional: null,
      exibirFoto: true,
    };
    expect(await service.atualizar(ctx, data)).toMatchObject({
      exibirFoto: true,
      versao: 2,
    });
    expect(tx.audit).toHaveBeenCalledOnce();
    await expect(service.atualizar(ctx, data)).rejects.toMatchObject({
      code: "CONFLITO",
    });
  });
});
it.each([
  { fotoCpf: "52998224725" },
  { senhaAtual: "a", senhaNova: "b" },
  { exibirFoto: true },
])("bloqueia entrada insegura %o", async (extra) => {
  const { service } = setup();
  await expect(
    service.atualizar(
      { usuarioId, tipoUsuario: "REGULAR", incorporado: false, requestId },
      {
        nome: "Ana",
        versao: 1,
        telefoneFuncional: null,
        exibirFoto: false,
        ...extra,
      },
    ),
  ).rejects.toThrow();
});
it("omite o documento", async () => {
  expect(
    await setup().service.obter({
      usuarioId,
      tipoUsuario: "REGULAR",
      incorporado: false,
    }),
  ).not.toHaveProperty("fotoCpf");
});
it("não troca senha no PATCH mesmo se a auditoria falhar", async () => {
  const { service, tx } = setup();
  vi.mocked(tx.audit).mockRejectedValue(new Error("audit"));
  await expect(
    service.atualizar(
      { usuarioId, tipoUsuario: "REGULAR", incorporado: false, requestId },
      {
        nome: "Ana",
        telefoneFuncional: null,
        versao: 1,
        fotoCpf: null,
        senhaAtual: "a",
        senhaNova: "b",
      },
    ),
  ).rejects.toThrow();
  expect(tx.updateProfile).not.toHaveBeenCalled();
});
