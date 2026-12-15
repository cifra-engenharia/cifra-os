import { describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { PerfilError } from "@/modules/perfil/perfil.errors";
import { GET, PATCH } from "./route";

const requireAuthenticatedUser = vi.hoisted(() => vi.fn());
const obter = vi.hoisted(() => vi.fn());
const atualizar = vi.hoisted(() => vi.fn());

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAuthenticatedUser,
}));
vi.mock("@/modules/perfil/runtime", () => ({
  createPerfilRuntime: () => ({ obter, atualizar }),
}));

describe("/api/perfil", () => {
  it("retorna 401 sem autenticação no GET e PATCH", async () => {
    requireAuthenticatedUser.mockRejectedValue(
      new AuthorizationError("AUTHENTICATION_REQUIRED"),
    );

    const getRes = await GET();
    expect(getRes.status).toBe(401);

    const patchRes = await PATCH(
      new Request("http://localhost/api/perfil", {
        method: "PATCH",
        body: JSON.stringify({}),
      }),
    );
    expect(patchRes.status).toBe(401);
  });

  it("retorna 403 para conta ADMIN", async () => {
    requireAuthenticatedUser.mockResolvedValueOnce({
      status: "AUTORIZADO",
      usuarioId: "11111111-1111-4111-8111-111111111111",
      tipoUsuario: "ADMIN",
    });

    const response = await GET();
    expect(response.status).toBe(403);
    expect(obter).not.toHaveBeenCalled();
  });

  it("retorna 409 quando o contexto de acesso mudou durante incorporação", async () => {
    requireAuthenticatedUser.mockRejectedValueOnce(
      new AuthorizationError("ACCESS_CONTEXT_CHANGED"),
    );

    const response = await PATCH(
      new Request("http://localhost/api/perfil", {
        method: "PATCH",
        body: JSON.stringify({}),
      }),
    );
    expect(response.status).toBe(409);
  });

  it("retorna 200 no GET para usuário regular com flag de incorporação", async () => {
    requireAuthenticatedUser.mockResolvedValueOnce({
      status: "AUTORIZADO",
      usuarioId: "11111111-1111-4111-8111-111111111111",
      tipoUsuario: "REGULAR",
      incorporacao: { email: "alvo@cifraengenharia.com.br" },
    });
    obter.mockResolvedValueOnce({
      id: "11111111-1111-4111-8111-111111111111",
      nome: "Maria Silva",
      email: "alvo@cifraengenharia.com.br",
      telefoneFuncional: null,
      exibirFoto: false,
      temVinculo: false,
      versao: 1,
      podeAlterarSenha: false,
    });

    const response = await GET();
    expect(response.status).toBe(200);
    expect(obter).toHaveBeenCalledWith({
      usuarioId: "11111111-1111-4111-8111-111111111111",
      tipoUsuario: "REGULAR",
      incorporado: true,
    });
  });

  it("mapeia erros de domínio do PATCH corretamente", async () => {
    requireAuthenticatedUser.mockResolvedValue({
      status: "AUTORIZADO",
      usuarioId: "11111111-1111-4111-8111-111111111111",
      tipoUsuario: "REGULAR",
    });

    atualizar.mockRejectedValueOnce(new PerfilError("SENHA_ATUAL_INVALIDA"));
    const invalidPassRes = await PATCH(
      new Request("http://localhost/api/perfil", {
        method: "PATCH",
        body: JSON.stringify({ versao: 1, nome: "Maria" }),
      }),
    );
    expect(invalidPassRes.status).toBe(400);

    atualizar.mockRejectedValueOnce(new PerfilError("CONFLITO"));
    const conflictRes = await PATCH(
      new Request("http://localhost/api/perfil", {
        method: "PATCH",
        body: JSON.stringify({ versao: 1, nome: "Maria" }),
      }),
    );
    expect(conflictRes.status).toBe(409);

    atualizar.mockRejectedValueOnce(
      new PerfilError("SENHA_BLOQUEADA_INCORPORACAO"),
    );
    const blockedRes = await PATCH(
      new Request("http://localhost/api/perfil", {
        method: "PATCH",
        body: JSON.stringify({ versao: 1, nome: "Maria" }),
      }),
    );
    expect(blockedRes.status).toBe(403);
  });
});
