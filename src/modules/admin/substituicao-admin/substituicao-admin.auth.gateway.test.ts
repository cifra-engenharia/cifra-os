import { describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { SupabaseAdminTransferAuthGateway } from "./substituicao-admin.auth.gateway";
import type { createSupabaseAdminClient } from "@/core/supabase/admin";

function setup() {
  const op = {
    id: randomUUID(),
    authUserId: randomUUID(),
    email: "novo@cifraengenharia.com.br",
  };
  const user = {
    id: op.authUserId,
    email: op.email,
    app_metadata: { admin_transfer_id: op.id },
  };
  const admin = {
    getUserById: vi.fn().mockResolvedValue({ data: { user }, error: null }),
    createUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
    updateUserById: vi
      .fn()
      .mockImplementation(async (_id, { app_metadata }) => ({
        data: { user: { ...user, app_metadata } },
        error: null,
      })),
    deleteUser: vi.fn().mockResolvedValue({ error: null }),
  };
  const factory = vi.fn(() => ({
    auth: { admin },
  })) as unknown as typeof createSupabaseAdminClient;
  return {
    op,
    admin,
    factory,
    gateway: new SupabaseAdminTransferAuthGateway(factory),
  };
}
describe("gateway Auth da substituição", () => {
  it("persiste o id reservado e marcador, confirma e-mail sem enviar nem usar temporária", async () => {
    const s = setup();
    await s.gateway.create(s.op);
    expect(s.admin.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        id: s.op.authUserId,
        email: s.op.email,
        email_confirm: true,
        app_metadata: { admin_transfer_id: s.op.id },
      }),
    );
    expect(s.admin.createUser.mock.calls[0][0].password).toHaveLength(64);
    expect(await s.gateway.identity(s.op.authUserId)).toEqual({
      id: s.op.authUserId,
      email: s.op.email,
      operacaoId: s.op.id,
      senhaTentativaId: null,
    });
  });
  it("distingue ausência confirmada de erro e não adota metadados divergentes", async () => {
    const s = setup();
    s.admin.getUserById.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 404, code: "user_not_found" },
    });
    expect(await s.gateway.identity(s.op.authUserId)).toBeNull();
    s.admin.getUserById.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 500 },
    });
    await expect(s.gateway.identity(s.op.authUserId)).rejects.toThrow(
      "Não foi possível",
    );
    s.admin.createUser.mockResolvedValueOnce({
      data: { user: { id: randomUUID(), email: s.op.email, app_metadata: {} } },
      error: null,
    });
    await expect(s.gateway.create(s.op)).rejects.toThrow();
  });
  it("atualiza senha por id e exclui definitivamente sem repassar erros brutos", async () => {
    const s = setup();
    const context = { operacaoId: s.op.id, tentativaId: randomUUID() };
    await s.gateway.password(s.op.authUserId, "Definitiva!321", context);
    await s.gateway.delete(s.op.authUserId);
    expect(s.admin.updateUserById).toHaveBeenCalledWith(s.op.authUserId, {
      password: "Definitiva!321",
      app_metadata: {
        admin_transfer_id: s.op.id,
        admin_transfer_password_attempt: context.tentativaId,
      },
    });
    expect(s.admin.deleteUser).toHaveBeenCalledWith(s.op.authUserId, false);
    s.admin.deleteUser.mockRejectedValue(Error("token secreto do provedor"));
    await expect(s.gateway.delete(s.op.authUserId)).rejects.not.toThrow(
      "token secreto do provedor",
    );
  });
  it("injeta timeout de cinco segundos nas chamadas ao provedor", async () => {
    const s = setup();
    await s.gateway.identity(s.op.authUserId);
    const fetcher = vi.mocked(s.factory).mock.calls[0][0]!;
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response());
    const timeout = vi.spyOn(AbortSignal, "timeout");
    try {
      await fetcher("https://auth.example.test", {});
      expect(fetch).toHaveBeenCalledWith(
        "https://auth.example.test",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(timeout).toHaveBeenCalledWith(5000);
    } finally {
      fetch.mockRestore();
      timeout.mockRestore();
    }
  });
});
