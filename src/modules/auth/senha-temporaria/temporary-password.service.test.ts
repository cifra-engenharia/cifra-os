import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { TemporaryPasswordHmac } from "./credential";
import { TemporaryPasswordService } from "./temporary-password.service";

const userId = randomUUID();
const actorId = randomUUID();
const authUserId = randomUUID();
const email = "pessoa@cifraengenharia.com.br";
const now = new Date("2026-09-23T12:00:00.000Z");

function fixture() {
  const credential = {
    id: randomUUID(),
    usuarioAlvoId: userId,
    authUserId,
    email,
    status: "ATIVA" as const,
    senhaHmac: null as string | null,
    expiraEm: new Date(now.getTime() + 30 * 60_000),
    tentativasFalhas: 0,
  };
  const tx = {
    lock: vi.fn(),
    findUserById: vi.fn().mockResolvedValue({
      id: userId,
      authUserId,
      email,
      status: "ATIVO",
      tipoUsuario: "REGULAR",
    }),
    findActiveByEmail: vi
      .fn()
      .mockImplementation(async () =>
        credential.status === "ATIVA" ? credential : null,
      ),
    invalidateActive: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue(credential.id),
    setMandatoryChange: vi.fn(),
    revokeSessions: vi.fn(),
    updateCredential: vi.fn().mockImplementation(async (_id, data) => {
      if (data.status)
        Object.assign(credential, { status: data.status, senhaHmac: null });
      if (data.failedAttempts !== undefined)
        credential.tentativasFalhas = data.failedAttempts;
    }),
    countRecentAttempts: vi.fn().mockResolvedValue({ ip: 0, identity: 0 }),
    recordAttempt: vi.fn(),
    audit: vi.fn(),
  };
  const repository = {
    transaction: async <T>(operation: (value: typeof tx) => Promise<T>) =>
      operation(tx),
    clearMandatoryChange: vi.fn(),
  };
  const policy = {
    getTemporaryPasswordPolicy: vi
      .fn()
      .mockResolvedValue({ validadeMinutos: 30, tentativasMaximas: 3 }),
  };
  const service = new TemporaryPasswordService(
    repository,
    policy,
    new TemporaryPasswordHmac(() => Buffer.alloc(32, 7)),
    () => now,
  );
  return { service, tx, credential, policy };
}

describe("TemporaryPasswordService", () => {
  it("emissão ADMIN adquire o mutex da substituição antes do lock do usuário", async () => {
    const { service, tx } = fixture();
    tx.findUserById.mockResolvedValueOnce({
      id: userId,
      authUserId,
      email,
      status: "ATIVO",
      tipoUsuario: "ADMIN",
    });
    await service.issue({ userId, actorId, type: "ADMIN" });
    expect(tx.lock.mock.calls.map(([key]) => key)).toEqual([
      "admin.transfer",
      `user:${userId}`,
    ]);
  });
  it("compartilha a correlação da emissão com a invalidação anterior e registra estados", async () => {
    const { service, tx } = fixture();
    const requestId = randomUUID();
    tx.invalidateActive.mockResolvedValueOnce([randomUUID()]);
    await service.issue({ userId, actorId, type: "USUARIO_COMUM", requestId });
    expect(tx.audit).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        requestId,
        before: { status: "ATIVA" },
        after: { status: "INVALIDADA" },
      }),
    );
    expect(tx.audit).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        requestId,
        after: { status: "ATIVA", tentativasFalhas: 0 },
      }),
    );
  });

  it("gera correlação por operação quando o consumidor não fornece contexto", async () => {
    const { service, tx } = fixture();
    await service.issue({ userId, actorId, type: "USUARIO_COMUM" });
    await service.issue({ userId, actorId, type: "USUARIO_COMUM" });
    const requestIds = tx.audit.mock.calls.map(([input]) => input.requestId);
    expect(requestIds[0]).toMatch(/^[a-f0-9-]{36}$/);
    expect(requestIds[1]).not.toBe(requestIds[0]);
  });

  it("emite credencial apenas como HMAC e captura validade", async () => {
    const { service, tx } = fixture();
    const issued = await service.issue({
      userId,
      actorId,
      type: "USUARIO_COMUM",
    });
    expect(issued.password).toHaveLength(20);
    expect(tx.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        actorId,
        hmac: expect.stringMatching(/^[a-f0-9]{64}$/),
        expiresAt: new Date(now.getTime() + 30 * 60_000),
      }),
    );
    expect(tx.create.mock.calls[0][0].hmac).not.toBe(issued.password);
    expect(tx.invalidateActive).toHaveBeenCalledWith(userId, now);
    expect(tx.setMandatoryChange).toHaveBeenCalledWith(userId, true);
    expect(tx.revokeSessions).toHaveBeenCalledWith(userId);
  });

  it("consome uma vez e impede reutilização", async () => {
    const { service, tx, credential } = fixture();
    const issued = await service.issue({
      userId,
      actorId,
      type: "USUARIO_COMUM",
    });
    credential.senhaHmac = tx.create.mock.calls[0][0].hmac;
    const requestId = randomUUID();
    const input = {
      email,
      password: issued.password,
      ip: "127.0.0.1",
      requestId,
    };
    await expect(service.consume(input)).resolves.toEqual({
      userId,
      authUserId,
      email,
    });
    expect(tx.updateCredential).toHaveBeenCalledWith(credential.id, {
      status: "USADA",
      at: now,
    });
    expect(tx.audit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "USO",
        requestId,
        before: { status: "ATIVA" },
        after: { status: "USADA" },
      }),
    );
    await expect(service.consume(input)).rejects.toThrow();
  });

  it("expira ao atingir o prazo", async () => {
    const { service, tx, credential } = fixture();
    credential.expiraEm = now;
    await expect(
      service.consume({ email, password: "errada", ip: "127.0.0.1" }),
    ).rejects.toThrow();
    expect(tx.updateCredential).toHaveBeenCalledWith(credential.id, {
      status: "EXPIRADA",
      at: now,
    });
    expect(tx.audit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "EXPIRACAO",
        requestId: expect.stringMatching(/^[a-f0-9-]{36}$/),
        before: { status: "ATIVA" },
        after: { status: "EXPIRADA" },
      }),
    );
  });

  it("invalida na terceira falha conforme a política imediata", async () => {
    const { service, tx, credential } = fixture();
    credential.senhaHmac = "a".repeat(64);
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await expect(
        service.consume({ email, password: "errada", ip: "127.0.0.1" }),
      ).rejects.toThrow();
    }
    expect(tx.updateCredential).toHaveBeenLastCalledWith(credential.id, {
      status: "INVALIDADA",
      failedAttempts: 3,
      at: now,
    });
    expect(tx.audit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "INVALIDACAO",
        before: { status: "ATIVA", tentativasFalhas: 2 },
        after: { status: "INVALIDADA", tentativasFalhas: 3 },
      }),
    );
  });

  it("audita invalidação ao aplicar um limite menor à credencial existente", async () => {
    const { service, tx, credential, policy } = fixture();
    credential.tentativasFalhas = 2;
    policy.getTemporaryPasswordPolicy.mockResolvedValue({
      validadeMinutos: 30,
      tentativasMaximas: 2,
    });
    await expect(
      service.consume({ email, password: "errada", ip: "127.0.0.1" }),
    ).rejects.toThrow();
    expect(tx.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "INVALIDACAO",
        before: { status: "ATIVA" },
        after: { status: "INVALIDADA" },
        requestId: expect.stringMatching(/^[a-f0-9-]{36}$/),
      }),
    );
  });

  it("limita tentativas por IP e identidade antes de validar a credencial", async () => {
    const { service, tx } = fixture();
    tx.countRecentAttempts.mockResolvedValue({ ip: 10, identity: 0 });
    await expect(
      service.consume({ email, password: "qualquer", ip: "127.0.0.1" }),
    ).rejects.toThrow();
    expect(tx.findActiveByEmail).not.toHaveBeenCalled();
  });

  it("revalida a credencial depois do lock para rejeitar uma substituição concorrente", async () => {
    const { service, tx, credential } = fixture();
    tx.findActiveByEmail
      .mockResolvedValueOnce(credential)
      .mockResolvedValueOnce(null);
    await expect(
      service.consume({ email, password: "qualquer", ip: "127.0.0.1" }),
    ).rejects.toThrow();
    expect(tx.updateCredential).not.toHaveBeenCalled();
  });
});
