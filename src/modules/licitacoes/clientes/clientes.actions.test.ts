import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: vi.fn(),
}));

import * as clienteActions from "./clientes.actions";
import { executeClienteMutation } from "./clientes.actions";
import { CLIENTE_PERMISSIONS } from "./clientes.permissions";

describe("actions de clientes", () => {
  it("exporta somente funções no módulo use server", () => {
    expect(
      Object.values(clienteActions).every(
        (value) => typeof value === "function",
      ),
    ).toBe(true);
  });

  it.each([
    ["CRIAR", CLIENTE_PERMISSIONS.criar],
    ["EDITAR", CLIENTE_PERMISSIONS.editar],
    ["INATIVAR", CLIENTE_PERMISSIONS.inativar],
    ["REATIVAR", CLIENTE_PERMISSIONS.reativar],
  ] as const)(
    "exige a permissão catalogada para %s",
    async (mutation, permission) => {
      const authorize = vi.fn().mockResolvedValue({ usuarioId: "usuario-1" });
      const execute = vi.fn().mockResolvedValue(undefined);

      const result = await executeClienteMutation(
        mutation,
        {},
        {
          authorize,
          execute,
          requestIdFactory: () => "request-1",
        },
      );

      expect(authorize).toHaveBeenCalledWith(permission);
      expect(execute).toHaveBeenCalledWith(
        mutation,
        {},
        {
          usuarioId: "usuario-1",
          requestId: "request-1",
        },
      );
      expect(result.status).toBe("SUCESSO");
    },
  );

  it("não expõe detalhes internos quando a autorização falha", async () => {
    const sensitiveDetail = "perfil-interno-123";
    const result = await executeClienteMutation(
      "CRIAR",
      {},
      {
        authorize: vi.fn().mockRejectedValue(new Error(sensitiveDetail)),
        execute: vi.fn(),
        requestIdFactory: () => "request-1",
      },
    );

    expect(result).toEqual({
      status: "ERRO",
      mensagem: "Não foi possível concluir a operação.",
    });
    expect(JSON.stringify(result)).not.toContain(sensitiveDetail);
  });
});
