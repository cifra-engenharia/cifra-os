import { describe, expect, it, vi } from "vitest";
import type { TemporaryPasswordTransaction } from "@/modules/auth/senha-temporaria/temporary-password.repository";
import {
  UsuarioSenhaService,
  USUARIO_SENHA_PERMISSION,
} from "./usuario-senha.service";
import type {
  UsuarioSenhaRepository,
  UsuarioSenhaTarget,
} from "./usuario-senha.repository";

const actorId = "10000000-0000-4000-8000-000000000001";
const targetId = "10000000-0000-4000-8000-000000000002";
const requestId = "10000000-0000-4000-8000-000000000003";
function fixture() {
  const credentials = {} as TemporaryPasswordTransaction;
  const target = vi
    .fn<() => Promise<UsuarioSenhaTarget | null>>()
    .mockResolvedValue({
      id: targetId,
      tipoUsuario: "REGULAR",
      status: "ATIVO",
      bloqueioTecnicoEmail: false,
    });
  const authorizedActor = vi.fn().mockResolvedValue(true);
  const repository: UsuarioSenhaRepository = {
    transaction: vi.fn(async (work) =>
      work({ credentials, target, authorizedActor }),
    ),
  };
  const authorize = vi
    .fn()
    .mockResolvedValue({ usuarioId: actorId, tipoUsuario: "ADMIN" });
  const passwords = {
    issueInTransaction: vi.fn().mockResolvedValue({
      password: "synthetic-only",
      expiresAt: new Date("2026-11-03T20:00:00Z"),
    }),
  };
  return {
    target,
    authorizedActor,
    repository,
    authorize,
    passwords,
    credentials,
    service: new UsuarioSenhaService(repository, passwords, authorize),
  };
}
describe("redefinição administrativa de senha", () => {
  it.each(["ADMIN", "REGULAR"])(
    "autoriza %s e reutiliza emissão transacional",
    async (tipoUsuario) => {
      const f = fixture();
      f.authorize.mockResolvedValue({ usuarioId: actorId, tipoUsuario });
      await expect(
        f.service.issue(
          targetId,
          { confirmado: true, motivo: "  Solicitação do usuário  " },
          requestId,
        ),
      ).resolves.toMatchObject({ password: "synthetic-only" });
      expect(f.authorize).toHaveBeenCalledWith(USUARIO_SENHA_PERMISSION);
      expect(f.authorizedActor).toHaveBeenCalledWith(actorId);
      expect(f.passwords.issueInTransaction).toHaveBeenCalledWith(
        f.credentials,
        {
          userId: targetId,
          actorId,
          type: "USUARIO_COMUM",
          requestId,
          reason: "Solicitação do usuário",
        },
      );
    },
  );
  it("nega falta de permissão antes da transação", async () => {
    const f = fixture();
    f.authorize.mockRejectedValue(new Error("negado"));
    await expect(
      f.service.issue(targetId, { confirmado: true }, requestId),
    ).rejects.toThrow();
    expect(f.repository.transaction).not.toHaveBeenCalled();
  });
  it("revalida executor após adquirir locks", async () => {
    const f = fixture();
    f.authorizedActor.mockResolvedValue(false);
    await expect(
      f.service.issue(targetId, { confirmado: true }, requestId),
    ).rejects.toThrow();
    expect(f.passwords.issueInTransaction).not.toHaveBeenCalled();
  });
  it.each([
    null,
    {
      id: targetId,
      tipoUsuario: "ADMIN",
      status: "ATIVO",
      bloqueioTecnicoEmail: false,
    },
    {
      id: targetId,
      tipoUsuario: "REGULAR",
      status: "INATIVO",
      bloqueioTecnicoEmail: false,
    },
    {
      id: targetId,
      tipoUsuario: "REGULAR",
      status: "ATIVO",
      bloqueioTecnicoEmail: true,
    },
  ])("rejeita alvo indisponível %#", async (target) => {
    const f = fixture();
    f.target.mockResolvedValue(target as UsuarioSenhaTarget | null);
    await expect(
      f.service.issue(targetId, { confirmado: true }, requestId),
    ).rejects.toThrow();
    expect(f.passwords.issueInTransaction).not.toHaveBeenCalled();
  });
  it("rejeita autorredefinição", async () => {
    const f = fixture();
    await expect(
      f.service.issue(actorId.toUpperCase(), { confirmado: true }, requestId),
    ).rejects.toThrow();
    expect(f.passwords.issueInTransaction).not.toHaveBeenCalled();
  });
  it("preserva AGUARDANDO_ACESSO e permite motivo ausente", async () => {
    const f = fixture();
    f.target.mockResolvedValue({
      id: targetId,
      tipoUsuario: "REGULAR",
      status: "AGUARDANDO_ACESSO",
      bloqueioTecnicoEmail: false,
    });
    await f.service.issue(targetId, { confirmado: true }, requestId);
    expect(f.passwords.issueInTransaction).toHaveBeenCalledWith(
      f.credentials,
      expect.objectContaining({ reason: null }),
    );
  });
  it.each([
    {},
    { confirmado: false },
    { confirmado: true, motivo: "x".repeat(501) },
    { confirmado: true, actorId },
    { confirmado: true, requestId },
  ])("exige confirmação e payload limitado %#", async (body) => {
    const f = fixture();
    await expect(f.service.issue(targetId, body, requestId)).rejects.toThrow();
    expect(f.passwords.issueInTransaction).not.toHaveBeenCalled();
  });
  it("não devolve credencial se a transação falhar após emissão", async () => {
    const f = fixture();
    vi.mocked(f.repository.transaction).mockImplementation(async (work) => {
      await work({
        credentials: f.credentials,
        target: f.target,
        authorizedActor: f.authorizedActor,
      });
      throw new Error("rollback");
    });
    await expect(
      f.service.issue(targetId, { confirmado: true }, requestId),
    ).rejects.toThrow("rollback");
  });
});
