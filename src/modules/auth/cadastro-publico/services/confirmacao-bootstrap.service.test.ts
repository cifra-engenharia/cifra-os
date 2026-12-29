import {
  StatusCadastroPendente,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InconsistenciaVinculoAuthError } from "../domain/errors";
import type {
  CadastroPendenteRecord,
  UsuarioLocalRecord,
} from "../domain/types";
import type {
  CadastroPublicoRepository,
  CadastroPublicoTransaction,
} from "../repositories/cadastro-publico.repository";
import { BootstrapUsuarioLocalService } from "./bootstrap-usuario-local.service";
import { ConfirmarCadastroPendenteService } from "./confirmar-cadastro-pendente.service";

const authUserId = "11111111-1111-4111-8111-111111111111";
const funcionarioId = "22222222-2222-4222-8222-222222222222";
const pendingId = "33333333-3333-4333-8333-333333333333";
const requestId = "44444444-4444-4444-8444-444444444444";
const userId = "55555555-5555-4555-8555-555555555555";
const now = new Date("2026-07-30T15:00:00.000Z");
const email = "danilo@cifraengenharia.com.br";

function createPending(
  status: StatusCadastroPendente = StatusCadastroPendente.PENDENTE,
): CadastroPendenteRecord {
  return {
    id: pendingId,
    ufLotacao: null,
    nome: null,
    funcionarioId,
    authUserId,
    email,
    status,
    expiraEm: new Date("2026-07-31T15:00:00.000Z"),
    reenviosNaJanela: 0,
    janelaReenviosIniciadaEm: null,
    ultimoReenvioEm: null,
    confirmadoEm: status === StatusCadastroPendente.CONFIRMADO ? now : null,
    expiradoEm: status === StatusCadastroPendente.EXPIRADO ? now : null,
    falhaEm: status === StatusCadastroPendente.FALHA ? now : null,
    codigoFalha: null,
    versao: status === StatusCadastroPendente.PENDENTE ? 1 : 2,
    createdAt: new Date("2026-07-30T14:00:00.000Z"),
    updatedAt: now,
  };
}

function createUser(
  status: StatusUsuario = StatusUsuario.AGUARDANDO_ACESSO,
): UsuarioLocalRecord {
  return {
    id: userId,
    authUserId,
    funcionarioId,
    email,
    tipoUsuario: TipoUsuario.REGULAR,
    status,
    versao: 1,
  };
}

function createTransaction() {
  return {
    acquireAdvisoryLocks: vi.fn().mockResolvedValue(undefined),
    getDatabaseNow: vi.fn().mockResolvedValue(now),
    findPendingByAuthUserId: vi.fn().mockResolvedValue(createPending()),
    findFuncionarioById: vi.fn().mockResolvedValue({
      id: funcionarioId,
      nome: "Danilo Souza Brun",
      possuiVinculoAtivo: true,
      possuiUsuario: false,
    }),
    transitionPending: vi.fn().mockResolvedValue(createPending("CONFIRMADO")),
    createAudit: vi.fn().mockResolvedValue(undefined),
    findLocalUserByAuthUserId: vi.fn().mockResolvedValue(null),
    findLocalUserByFuncionarioId: vi.fn().mockResolvedValue(null),
    countActiveProfiles: vi.fn().mockResolvedValue(0),
    createLocalUser: vi.fn().mockResolvedValue(createUser()),
    updateLocalUserStatus: vi.fn(),
    createUserAudit: vi.fn().mockResolvedValue(undefined),
    notificarCadastro: vi.fn(),
  } as unknown as CadastroPublicoTransaction;
}

function createRepository(transaction: CadastroPublicoTransaction) {
  return {
    withTransaction: vi.fn((operation) => operation(transaction)),
  } as CadastroPublicoRepository;
}

const confirmationInput = {
  authUserId,
  funcionarioId,
  email,
  requestId,
};

beforeEach(() => {
  vi.clearAllMocks();
});

it("usa o vínculo administrado só para reconciliar uma conta existente", async () => {
  const transaction = createTransaction();
  const service = new BootstrapUsuarioLocalService(createRepository(transaction));
  const input = { ...confirmationInput, vinculoAdministrado: true as const, funcionarioId: null };
  await expect(service.execute(input)).rejects.toMatchObject({ code: "PENDENCIA_NAO_ENCONTRADA" });
  expect(transaction.createLocalUser).not.toHaveBeenCalled();
  vi.mocked(transaction.findLocalUserByAuthUserId).mockResolvedValue({
    ...createUser(), funcionarioId: null,
  });
  await expect(service.execute(input)).resolves.toMatchObject({ usuarioId: userId, criado: false });
  expect(transaction.findPendingByAuthUserId).not.toHaveBeenCalled();
  expect(transaction.notificarCadastro).not.toHaveBeenCalled();
});

describe("ConfirmarCadastroPendenteService", () => {
  it("confirma PENDENTE e audita na mesma transação", async () => {
    const transaction = createTransaction();
    const service = new ConfirmarCadastroPendenteService(
      createRepository(transaction),
    );

    await expect(service.execute(confirmationInput)).resolves.toEqual({
      cadastroPendenteId: pendingId,
      status: "CONFIRMADO",
      reutilizada: false,
    });
    expect(transaction.transitionPending).toHaveBeenCalledWith({
      cadastroPendenteId: pendingId,
      versao: 1,
      status: StatusCadastroPendente.CONFIRMADO,
      now,
    });
    expect(transaction.createAudit).toHaveBeenCalledOnce();
  });

  it("reutiliza confirmação já concluída sem nova auditoria", async () => {
    const transaction = createTransaction();
    vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue(
      createPending(StatusCadastroPendente.CONFIRMADO),
    );
    const service = new ConfirmarCadastroPendenteService(
      createRepository(transaction),
    );

    await expect(service.execute(confirmationInput)).resolves.toMatchObject({
      status: "CONFIRMADO",
      reutilizada: true,
    });
    expect(transaction.transitionPending).not.toHaveBeenCalled();
    expect(transaction.createAudit).not.toHaveBeenCalled();
  });

  it.each([StatusCadastroPendente.EXPIRADO, StatusCadastroPendente.FALHA])(
    "rejeita status terminal incompatível %s",
    async (status) => {
      const transaction = createTransaction();
      vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue(
        createPending(status),
      );
      const service = new ConfirmarCadastroPendenteService(
        createRepository(transaction),
      );

      await expect(service.execute(confirmationInput)).rejects.toMatchObject({
        code: "STATUS_PENDENCIA_INCOMPATIVEL",
      });
      expect(transaction.createAudit).not.toHaveBeenCalled();
    },
  );

  it("rejeita vínculo divergente sem transicionar", async () => {
    const transaction = createTransaction();
    vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue({
      ...createPending(),
      funcionarioId: "66666666-6666-4666-8666-666666666666",
    });
    const service = new ConfirmarCadastroPendenteService(
      createRepository(transaction),
    );

    await expect(service.execute(confirmationInput)).rejects.toBeInstanceOf(
      InconsistenciaVinculoAuthError,
    );
    expect(transaction.transitionPending).not.toHaveBeenCalled();
  });
});

describe("BootstrapUsuarioLocalService", () => {
  it("preserva a conta quando a tarefa de envio não pode ser agendada", async () => {
    const tx = createTransaction();
    vi.mocked(tx.notificarCadastro).mockResolvedValue(pendingId);
    const agendar = vi.fn(() => {
      throw new Error("indisponível");
    });
    const service = new BootstrapUsuarioLocalService(
      createRepository(tx),
      false,
      agendar,
    );
    await expect(service.execute(confirmationInput)).resolves.toMatchObject({
      criado: true,
    });
    expect(agendar).toHaveBeenCalledOnce();
  });
  it("agenda o evento uma única vez após a confirmação da transação", async () => {
    const tx = createTransaction();
    const agendar = vi.fn();
    vi.mocked(tx.notificarCadastro).mockResolvedValue(pendingId);
    let commit = false;
    const repository: CadastroPublicoRepository = {
      async withTransaction(operation) {
        const result = await operation(tx);
        expect(agendar).not.toHaveBeenCalled();
        if (!commit) throw new Error("rollback");
        return result;
      },
    };
    const service = new BootstrapUsuarioLocalService(repository, false, agendar);
    await expect(service.execute(confirmationInput)).rejects.toThrow("rollback");
    expect(agendar).not.toHaveBeenCalled();
    commit = true;
    await service.execute(confirmationInput);
    expect(agendar).toHaveBeenCalledExactlyOnceWith(pendingId);
  });
  it.each([StatusUsuario.AGUARDANDO_ACESSO, StatusUsuario.INATIVO])(
    "reutiliza conta manual %s sem pendência de autocadastro",
    async (status) => {
      const transaction = createTransaction();
      const user = createUser(status);
      vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue(null);
      vi.mocked(transaction.findLocalUserByAuthUserId).mockResolvedValue(user);
      vi.mocked(transaction.findLocalUserByFuncionarioId).mockResolvedValue(
        user,
      );
      const service = new BootstrapUsuarioLocalService(
        createRepository(transaction),
      );

      await expect(
        service.execute({ ...confirmationInput, email }),
      ).resolves.toMatchObject({
        usuarioId: userId,
        status,
        criado: false,
      });
      expect(transaction.createLocalUser).not.toHaveBeenCalled();
      expect(transaction.transitionPending).not.toHaveBeenCalled();
      expect(transaction.updateLocalUserStatus).not.toHaveBeenCalled();
    },
  );

  it("não cria usuário sem pendência nem conta local", async () => {
    const transaction = createTransaction();
    vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue(null);
    const service = new BootstrapUsuarioLocalService(
      createRepository(transaction),
    );
    await expect(
      service.execute({ ...confirmationInput, email }),
    ).rejects.toMatchObject({ code: "PENDENCIA_NAO_ENCONTRADA" });
    expect(transaction.createLocalUser).not.toHaveBeenCalled();
  });

  it.each(["email", "funcionario", "tipo", "vinculo_inativo"])(
    "rejeita conta manual com %s inconsistente",
    async (scenario) => {
      const transaction = createTransaction();
      const user = createUser();
      vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue(null);
      if (scenario === "email") user.email = "outro@cifraengenharia.com.br";
      if (scenario === "tipo") user.tipoUsuario = TipoUsuario.ADMIN;
      vi.mocked(transaction.findLocalUserByAuthUserId).mockResolvedValue(user);
      vi.mocked(transaction.findLocalUserByFuncionarioId).mockResolvedValue(
        scenario === "funcionario" ? null : user,
      );
      if (scenario === "vinculo_inativo")
        vi.mocked(transaction.findFuncionarioById).mockResolvedValue(null);
      const service = new BootstrapUsuarioLocalService(
        createRepository(transaction),
      );
      await expect(
        service.execute({ ...confirmationInput, email }),
      ).rejects.toBeInstanceOf(InconsistenciaVinculoAuthError);
      expect(transaction.createLocalUser).not.toHaveBeenCalled();
      expect(transaction.updateLocalUserStatus).not.toHaveBeenCalled();
    },
  );

  it("cria usuário regular em AGUARDANDO_ACESSO sem atribuir perfil", async () => {
    const transaction = createTransaction();
    vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue(
      createPending(StatusCadastroPendente.CONFIRMADO),
    );
    const service = new BootstrapUsuarioLocalService(
      createRepository(transaction),
    );

    await expect(
      service.execute({ ...confirmationInput, email }),
    ).resolves.toEqual({
      usuarioId: userId,
      status: StatusUsuario.AGUARDANDO_ACESSO,
      criado: true,
    });
    expect(transaction.createLocalUser).toHaveBeenCalledWith({
      authUserId,
      funcionarioId,
      email,
      status: StatusUsuario.AGUARDANDO_ACESSO,
      now,
    });
    expect(transaction.createUserAudit).toHaveBeenCalledOnce();
    expect(transaction.countActiveProfiles).not.toHaveBeenCalled();
  });

  it("copia o nome da pendência para o usuário local criado na confirmação", async () => {
    const transaction = createTransaction();
    vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue({
      ...createPending(StatusCadastroPendente.CONFIRMADO),
      funcionarioId: null,
      ufLotacao: "PE",
      nome: "Maria Oliveira",
    });
    const service = new BootstrapUsuarioLocalService(
      createRepository(transaction),
    );

    await service.execute({
      ...confirmationInput,
      funcionarioId: null,
      email,
    });

    expect(transaction.notificarCadastro).toHaveBeenCalledExactlyOnceWith(
      userId,
      requestId,
      now,
    );
    expect(transaction.createLocalUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email,
        ufLotacao: "PE",
        nome: "Maria Oliveira",
      }),
    );
  });

  it("reutiliza usuário existente com vínculo correto", async () => {
    const transaction = createTransaction();
    const user = createUser();
    vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue(
      createPending(StatusCadastroPendente.CONFIRMADO),
    );
    vi.mocked(transaction.findLocalUserByAuthUserId).mockResolvedValue(user);
    vi.mocked(transaction.findLocalUserByFuncionarioId).mockResolvedValue(user);
    const service = new BootstrapUsuarioLocalService(
      createRepository(transaction),
    );

    await expect(
      service.execute({ ...confirmationInput, email }),
    ).resolves.toEqual({
      usuarioId: userId,
      status: StatusUsuario.AGUARDANDO_ACESSO,
      criado: false,
    });
    expect(transaction.createLocalUser).not.toHaveBeenCalled();
    expect(transaction.createUserAudit).not.toHaveBeenCalled();
  });

  it("não reativa usuário INATIVO", async () => {
    const transaction = createTransaction();
    const user = createUser(StatusUsuario.INATIVO);
    vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue(
      createPending(StatusCadastroPendente.CONFIRMADO),
    );
    vi.mocked(transaction.findLocalUserByAuthUserId).mockResolvedValue(user);
    vi.mocked(transaction.findLocalUserByFuncionarioId).mockResolvedValue(user);
    const service = new BootstrapUsuarioLocalService(
      createRepository(transaction),
    );

    await expect(
      service.execute({ ...confirmationInput, email }),
    ).resolves.toMatchObject({
      status: StatusUsuario.INATIVO,
      criado: false,
    });
    expect(transaction.updateLocalUserStatus).not.toHaveBeenCalled();
  });

  it("rejeita usuário existente com vínculo conflitante", async () => {
    const transaction = createTransaction();
    vi.mocked(transaction.findPendingByAuthUserId).mockResolvedValue(
      createPending(StatusCadastroPendente.CONFIRMADO),
    );
    vi.mocked(transaction.findLocalUserByAuthUserId).mockResolvedValue(
      createUser(),
    );
    vi.mocked(transaction.findLocalUserByFuncionarioId).mockResolvedValue(null);
    const service = new BootstrapUsuarioLocalService(
      createRepository(transaction),
    );

    await expect(
      service.execute({ ...confirmationInput, email }),
    ).rejects.toMatchObject({
      code: "USUARIO_LOCAL_CONFLITANTE",
    });
    expect(transaction.createLocalUser).not.toHaveBeenCalled();
  });
});
