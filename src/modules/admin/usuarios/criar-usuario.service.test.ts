import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";
import { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";

import {
  CriarUsuarioService,
  CriarUsuarioError,
} from "./criar-usuario.service";
import type { CriarUsuarioRepository } from "./criar-usuario.repository";

const funcionarioId = randomUUID();
const actorId = randomUUID();
const authUserId = randomUUID();
const perfilId = randomUUID();
const requestId = randomUUID();

function fixture() {
  const tx = {
    createUser: vi
      .fn()
      .mockResolvedValue({ id: randomUUID(), status: "AGUARDANDO_ACESSO" }),
    temporaryPassword: {
      lock: vi.fn(),
      findUserById: vi.fn().mockResolvedValue({
        id: randomUUID(),
        status: "ATIVO",
        tipoUsuario: "REGULAR",
      }),
      invalidateActive: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue(randomUUID()),
      setMandatoryChange: vi.fn(),
      revokeSessions: vi.fn(),
      audit: vi.fn(),
      findActiveByEmail: vi.fn(),
      updateCredential: vi.fn(),
      countRecentAttempts: vi.fn(),
      recordAttempt: vi.fn(),
    },
  };
  const repository = {
    check: vi.fn().mockResolvedValue({
      funcionarioExists: true,
      linked: false,
      emailExists: false,
      profileActive: true,
    }),
    transaction: vi.fn(
      <T>(operation: (value: typeof tx) => Promise<T>): Promise<T> =>
        operation(tx),
    ),
    auditCompensationFailure: vi.fn(),
  };
  const auth = {
    create: vi.fn().mockResolvedValue(authUserId),
    remove: vi.fn(),
  };
  const policy = {
    getTemporaryPasswordPolicy: vi
      .fn()
      .mockResolvedValue({ validadeMinutos: 30, tentativasMaximas: 3 }),
  };
  const temporary = new TemporaryPasswordService(
    { transaction: vi.fn(), clearMandatoryChange: vi.fn() },
    policy,
    new TemporaryPasswordHmac(() => Buffer.alloc(32, 7)),
  );
  const service = new CriarUsuarioService(
    repository as unknown as CriarUsuarioRepository,
    auth,
    temporary,
  );
  const input = {
    funcionarioId,
    email: "  Pessoa@CifraEngenharia.com.br  ",
    perfilId: null,
    actorId,
    requestId,
  };
  return { service, repository, auth, tx, input };
}

describe("CriarUsuarioService", () => {
  it.each([
    [
      "funcionário inexistente",
      { funcionarioExists: false },
      "FUNCIONARIO_INEXISTENTE",
    ],
    ["funcionário vinculado", { linked: true }, "FUNCIONARIO_VINCULADO"],
    ["e-mail duplicado", { emailExists: true }, "EMAIL_DUPLICADO"],
    ["perfil inativo", { profileActive: false }, "PERFIL_INVALIDO"],
  ])("rejeita %s antes do Auth", async (_label, state, code) => {
    const { service, repository, auth, input } = fixture();
    repository.check.mockResolvedValueOnce({
      funcionarioExists: true,
      linked: false,
      emailExists: false,
      profileActive: true,
      ...state,
    });
    await expect(service.execute({ ...input, perfilId })).rejects.toMatchObject(
      { code },
    );
    expect(auth.create).not.toHaveBeenCalled();
  });

  it("rejeita domínio externo antes do Auth", async () => {
    const { service, auth, input } = fixture();
    await expect(
      service.execute({ ...input, email: "pessoa@outro.com" }),
    ).rejects.toMatchObject({ code: "EMAIL_INVALIDO" });
    expect(auth.create).not.toHaveBeenCalled();
  });

  it.each([null, perfilId])(
    "cria com perfil %s e emite HMAC na mesma transação",
    async (selectedProfile) => {
      const { service, auth, tx, input } = fixture();
      const result = await service.execute({
        ...input,
        perfilId: selectedProfile,
      });
      expect(auth.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "pessoa@cifraengenharia.com.br",
          funcionarioId,
          internalPassword: expect.any(String),
        }),
      );
      expect(auth.create.mock.calls[0][0].internalPassword).not.toBe(
        result.temporaryPassword,
      );
      expect(auth.create.mock.calls[0][0].internalPassword).toMatch(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%&*+_\-])[A-Za-z\d!@#$%&*+_\-]{68}$/,
      );
      expect(tx.createUser).toHaveBeenCalledWith(
        expect.objectContaining({
          authUserId,
          funcionarioId,
          perfilId: selectedProfile,
          status: selectedProfile ? "ATIVO" : "AGUARDANDO_ACESSO",
          actorId,
          requestId,
        }),
      );
      expect(tx.temporaryPassword.create).toHaveBeenCalledWith(
        expect.objectContaining({
          hmac: expect.stringMatching(/^[a-f0-9]{64}$/),
        }),
      );
      expect(tx.temporaryPassword.create.mock.calls[0][0].hmac).not.toBe(
        result.temporaryPassword,
      );
      expect(result.temporaryPassword).toHaveLength(20);
      expect(auth.remove).not.toHaveBeenCalled();
    },
  );

  it("não cria usuário local nem retorna segredo quando o Auth falha", async () => {
    const { service, auth, repository, input } = fixture();
    auth.create.mockRejectedValueOnce(new Error("provider secret"));
    await expect(service.execute(input)).rejects.toThrow(
      "Não foi possível criar o usuário.",
    );
    expect(repository.transaction).not.toHaveBeenCalled();
  });

  it("compensa falha local sem retornar credencial", async () => {
    const { service, auth, repository, input } = fixture();
    repository.transaction.mockRejectedValueOnce(new Error("database secret"));
    await expect(service.execute(input)).rejects.toThrow(CriarUsuarioError);
    expect(auth.remove).toHaveBeenCalledWith(authUserId);
    expect(repository.auditCompensationFailure).not.toHaveBeenCalled();
  });

  it("audita falha da compensação somente com identificadores e código estático", async () => {
    const { service, auth, repository, input } = fixture();
    repository.transaction.mockRejectedValueOnce(new Error("database secret"));
    auth.remove.mockRejectedValueOnce(new Error("provider secret"));
    await expect(service.execute(input)).rejects.toThrow(CriarUsuarioError);
    expect(repository.auditCompensationFailure).toHaveBeenCalledWith({
      requestId,
      authUserId,
    });
    expect(
      JSON.stringify(repository.auditCompensationFailure.mock.calls),
    ).not.toMatch(/secret|password|senha/i);
  });

  it("mantém o erro sanitizado se a auditoria técnica também ficar indisponível", async () => {
    const { service, auth, repository, input } = fixture();
    repository.transaction.mockRejectedValueOnce(new Error("database secret"));
    auth.remove.mockRejectedValueOnce(new Error("provider secret"));
    repository.auditCompensationFailure.mockRejectedValueOnce(
      new Error("audit secret"),
    );
    await expect(service.execute(input)).rejects.toThrow(
      "Não foi possível criar o usuário.",
    );
  });
});
