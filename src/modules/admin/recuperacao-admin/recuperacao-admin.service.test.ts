import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  AdminRecoveryService,
  ADMIN_RECOVERY_PERMISSION,
} from "./recuperacao-admin.service";
import type { AdminRecoveryTransaction } from "./recuperacao-admin.repository";

function fixture() {
  const actor = {
    usuarioId: randomUUID(),
    tipoUsuario: "REGULAR" as "REGULAR" | "ADMIN",
  };
  const adminId = randomUUID();
  const authorize = vi.fn(async () => actor);
  const tx = {
    currentAdmin: vi.fn(async () => ({ id: adminId })),
    authorizedActor: vi.fn(async () => true),
    findRequest: vi.fn(
      async () =>
        null as { tipo: string; alvoId: string; actorId: string | null } | null,
    ),
    credentials: {},
    events: {},
  } as unknown as AdminRecoveryTransaction;
  const transaction = vi.fn();
  const issueInTransaction = vi.fn(async () => ({
    password: "synthetic-secret",
    expiresAt: new Date("2026-11-03T13:00:00Z"),
  }));
  const registrar = vi.fn(async () => ({}));
  const service = new AdminRecoveryService(
    {
      transaction: (fn) => {
        transaction();
        return fn(tx);
      },
    },
    { issueInTransaction },
    { registrar },
    authorize,
  );
  const input = {
    requestId: randomUUID(),
    expectedAdminId: adminId,
    confirmed: true,
  };
  return {
    actor,
    adminId,
    authorize,
    tx,
    transaction,
    issueInTransaction,
    registrar,
    service,
    input,
  };
}

describe("recuperação do Admin", () => {
  it("exige somente a permissão exclusiva e emite com avisos na mesma transação", async () => {
    const f = fixture();
    expect(await f.service.recover(f.input)).toMatchObject({
      status: "EMITIDA",
      password: "synthetic-secret",
    });
    expect(f.authorize).toHaveBeenCalledWith(ADMIN_RECOVERY_PERMISSION);
    expect(f.issueInTransaction).toHaveBeenCalledWith(f.tx.credentials, {
      userId: f.adminId,
      actorId: f.actor.usuarioId,
      type: "ADMIN",
      requestId: f.input.requestId,
    });
    expect(f.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        eventoId: f.input.requestId,
        tipo: "ADMIN_RECUPERADO",
        alvoId: f.adminId,
      }),
      { actorId: f.actor.usuarioId, requestId: f.input.requestId },
      f.tx.events,
    );
    expect(JSON.stringify(vi.mocked(f.registrar).mock.calls)).not.toContain(
      "synthetic-secret",
    );
  });
  it("não retorna o segredo nem repete a emissão de solicitação processada", async () => {
    const f = fixture();
    vi.mocked(f.tx.findRequest).mockResolvedValue({
      tipo: "ADMIN_RECUPERADO",
      alvoId: f.adminId,
      actorId: f.actor.usuarioId,
    });
    expect(await f.service.recover(f.input)).toEqual({
      status: "JA_PROCESSADA",
    });
    expect(f.issueInTransaction).not.toHaveBeenCalled();
    expect(f.registrar).not.toHaveBeenCalled();
  });
  it.each(["actor", "target", "type"])(
    "recusa UUID já vinculado a outro %s",
    async (field) => {
      const f = fixture();
      vi.mocked(f.tx.findRequest).mockResolvedValue({
        tipo: field === "type" ? "OUTRO" : "ADMIN_RECUPERADO",
        alvoId: field === "target" ? randomUUID() : f.adminId,
        actorId: field === "actor" ? randomUUID() : f.actor.usuarioId,
      });
      await expect(f.service.recover(f.input)).rejects.toThrow();
      expect(f.issueInTransaction).not.toHaveBeenCalled();
    },
  );
  it("recusa o próprio Admin mesmo com autorização geral", async () => {
    const f = fixture();
    f.actor.tipoUsuario = "ADMIN";
    await expect(f.service.recover(f.input)).rejects.toThrow();
    await expect(f.service.current()).rejects.toThrow();
    expect(f.transaction).not.toHaveBeenCalled();
  });
  it("recusa sessão inválida ou permissão ausente antes da transação", async () => {
    const f = fixture();
    f.authorize.mockRejectedValue(new Error("NEGADO"));
    await expect(f.service.recover(f.input)).rejects.toThrow();
    expect(f.transaction).not.toHaveBeenCalled();
  });
  it("confere novamente o executor dentro da transação", async () => {
    const f = fixture();
    vi.mocked(f.tx.authorizedActor).mockResolvedValue(false);
    await expect(f.service.recover(f.input)).rejects.toThrow();
    expect(f.issueInTransaction).not.toHaveBeenCalled();
  });
  it("exige atualização se o Admin mudou desde a abertura da tela", async () => {
    const f = fixture();
    vi.mocked(f.tx.currentAdmin).mockResolvedValue({ id: randomUUID() });
    await expect(f.service.recover(f.input)).rejects.toThrow();
    expect(f.issueInTransaction).not.toHaveBeenCalled();
  });
  it("recusa Admin ausente, inativo ou com bloqueio técnico", async () => {
    const f = fixture();
    vi.mocked(f.tx.currentAdmin).mockResolvedValue(null);
    await expect(f.service.recover(f.input)).rejects.toThrow();
    expect(f.issueInTransaction).not.toHaveBeenCalled();
  });
  it.each([false, undefined])(
    "exige confirmação explícita: %s",
    async (confirmed) => {
      const f = fixture();
      await expect(
        f.service.recover({ ...f.input, confirmed }),
      ).rejects.toThrow();
      expect(f.issueInTransaction).not.toHaveBeenCalled();
    },
  );
  it.each(["requestId", "expectedAdminId"])(
    "valida o UUID de %s",
    async (field) => {
      const f = fixture();
      await expect(
        f.service.recover({ ...f.input, [field]: "invalid" }),
      ).rejects.toThrow();
      expect(f.transaction).not.toHaveBeenCalled();
    },
  );
  it("propaga falha dos avisos sem retornar a senha", async () => {
    const f = fixture();
    f.registrar.mockRejectedValue(new Error("falha persistência"));
    await expect(f.service.recover(f.input)).rejects.toThrow(
      "falha persistência",
    );
  });
});
