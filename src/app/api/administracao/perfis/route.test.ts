import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { PerfilService } from "@/modules/admin/perfis/perfis.service";
import type { PerfilRepository } from "@/modules/admin/perfis/perfis.repository";
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  context: vi.fn(),
  transaction: vi.fn(),
  list: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.context,
}));
vi.mock("@/modules/admin/perfis/runtime", () => ({
  createPerfilRuntime: () =>
    new PerfilService(
      {
        withTransaction: mocks.transaction,
        list: mocks.list,
      } as PerfilRepository,
      mocks.authorize,
    ),
}));
import { GET, POST } from "./route";
import { PATCH as edit } from "./[id]/route";
import { POST as preview } from "./[id]/impacto/route";
import { PATCH as status } from "./[id]/status/route";
import {
  GET as permissions,
  PATCH as savePermissions,
} from "./[id]/permissoes/route";
import { POST as previewPermissions } from "./[id]/permissoes/impacto/route";
const id = randomUUID(),
  actorId = randomUUID();
const context = { params: Promise.resolve({ id }) };
const request = (body: unknown) =>
  new Request("http://localhost/api/administracao/perfis", {
    method: "POST",
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue({ usuarioId: actorId });
  mocks.context.mockResolvedValue({
    user: { tipoUsuario: "REGULAR" },
    permissions: new Set(),
  });
});
describe("endpoints de perfis", () => {
  it("responde sem cache e sem concessões implícitas", async () => {
    mocks.list.mockResolvedValue({ items: [], total: 0 });
    const result = await GET(
      new Request("http://localhost/api/administracao/perfis"),
    );
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(await result.json()).toMatchObject({
      capabilities: { gerenciar: false, alterarStatus: false },
    });
  });
  it("bloqueia todos os caminhos sem autorização", async () => {
    mocks.authorize.mockRejectedValue(new AuthorizationError("ACCESS_DENIED"));
    mocks.context.mockRejectedValue(new AuthorizationError("ACCESS_DENIED"));
    for (const result of [
      await GET(new Request("http://localhost")),
      await POST(request({})),
      await edit(request({}), context),
      await preview(request({}), context),
      await status(request({}), context),
      await permissions(request({}), context),
      await previewPermissions(request({}), context),
      await savePermissions(request({}), context),
    ])
      expect(result.status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it("recuperação do Admin não concede gerenciamento de permissões", async () => {
    mocks.context.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set(["admin.usuarios.redefinir_senha_admin"]),
    });
    mocks.list.mockResolvedValue({ items: [], total: 0 });
    expect(
      await (await GET(new Request("http://localhost"))).json(),
    ).toMatchObject({ capabilities: { gerenciarPermissoes: false } });
    mocks.authorize.mockImplementation(async (code) => {
      if (code !== "admin.usuarios.redefinir_senha_admin")
        throw new AuthorizationError("ACCESS_DENIED");
    });
    expect((await permissions(request({}), context)).status).toBe(403);
    expect((await previewPermissions(request({}), context)).status).toBe(403);
    expect((await savePermissions(request({}), context)).status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("cadastro não permite alterar status nem fornecer executor", async () => {
    expect(
      (await edit(request({ nome: "Teste", versao: 1, ativo: false }), context))
        .status,
    ).toBe(400);
    expect(
      (await POST(request({ nome: "Teste", actorId: randomUUID() }))).status,
    ).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("criação usa executor e correlação do servidor", async () => {
    const audit = vi.fn();
    mocks.transaction.mockImplementation((fn) =>
      fn({
        names: async () => [],
        create: async () => ({ id, nome: "Teste", ativo: true, versao: 1 }),
        audit,
      }),
    );
    const result = await POST(request({ nome: "Teste" }));
    expect(result.status).toBe(201);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId,
        requestId: result.headers.get("x-correlation-id"),
      }),
    );
  });
});
